// Package assembly pulls the product structure (the BOM) out of a parsed
// STEP file. In AP203/AP214/AP242 the chain is:
//
//	PRODUCT -> PRODUCT_DEFINITION_FORMATION -> PRODUCT_DEFINITION
//	NEXT_ASSEMBLY_USAGE_OCCURRENCE(parent definition, child definition)
//
// Each NAUO is one placed instance, so two instances of the same bolt in one
// parent means quantity 2. QUANTIFIED_ASSEMBLY_COMPONENT_USAGE carries an
// explicit quantity instead.
package assembly

import (
	"fmt"
	"sort"

	"github.com/egetaslicay/partwise/services/cad-ingest/internal/step"
)

type Node struct {
	PartNumber  string  `json:"part_number"`
	Name        string  `json:"name"`
	Description string  `json:"description,omitempty"`
	Quantity    float64 `json:"quantity"`
	Children    []*Node `json:"children,omitempty"`
}

type Stats struct {
	Entities int `json:"entities"`
	Products int `json:"products"`
	Usages   int `json:"usages"`
}

type Result struct {
	FileName          string   `json:"file_name"`
	OriginatingSystem string   `json:"originating_system"`
	Schema            string   `json:"schema"`
	Roots             []*Node  `json:"roots"`
	Stats             Stats    `json:"stats"`
	Warnings          []string `json:"warnings"`
}

type product struct {
	id, pn, name, desc string
}

var formationTypes = []string{
	"PRODUCT_DEFINITION_FORMATION",
	"PRODUCT_DEFINITION_FORMATION_WITH_SPECIFIED_SOURCE",
}

var definitionTypes = []string{
	"PRODUCT_DEFINITION",
	"PRODUCT_DEFINITION_WITH_ASSOCIATED_DOCUMENTS",
}

// Extract builds the assembly tree. Nodes are keyed by PRODUCT, so several
// definitions of one product (design, analysis, ...) collapse into one part.
func Extract(f *step.File) (*Result, error) {
	res := &Result{
		FileName:          f.Header.FileName,
		OriginatingSystem: f.Header.OriginatingSystem,
		Schema:            f.Header.Schema,
		Warnings:          []string{},
		Stats:             Stats{Entities: len(f.Entities)},
	}

	products := map[int]*product{}
	for _, e := range f.ByType("PRODUCT") {
		a := partArgs(e, "PRODUCT")
		products[e.ID] = &product{pn: argStr(a, 0), name: argStr(a, 1), desc: argStr(a, 2)}
	}
	res.Stats.Products = len(products)
	if len(products) == 0 {
		return nil, fmt.Errorf("no PRODUCT entities: this file has no product structure")
	}

	formationToProduct := map[int]int{}
	for _, t := range formationTypes {
		for _, e := range f.ByType(t) {
			formationToProduct[e.ID] = argRef(partArgs(e, t), 2)
		}
	}
	defToProduct := map[int]int{}
	for _, t := range definitionTypes {
		for _, e := range f.ByType(t) {
			if pid, ok := formationToProduct[argRef(partArgs(e, t), 2)]; ok {
				defToProduct[e.ID] = pid
			}
		}
	}

	// parent product -> child product -> quantity
	uses := map[int]map[int]float64{}
	isChild := map[int]bool{}
	addUse := func(e *step.Entity, a []step.Value, qty float64) {
		parent, okP := defToProduct[argRef(a, 3)]
		child, okC := defToProduct[argRef(a, 4)]
		if !okP || !okC {
			res.Warnings = append(res.Warnings, fmt.Sprintf("usage #%d points at an unknown product definition", e.ID))
			return
		}
		if uses[parent] == nil {
			uses[parent] = map[int]float64{}
		}
		uses[parent][child] += qty
		isChild[child] = true
		res.Stats.Usages++
	}
	for _, e := range f.ByType("NEXT_ASSEMBLY_USAGE_OCCURRENCE") {
		addUse(e, partArgs(e, "NEXT_ASSEMBLY_USAGE_OCCURRENCE"), 1)
	}
	for _, e := range f.ByType("QUANTIFIED_ASSEMBLY_COMPONENT_USAGE") {
		a := partArgs(e, "QUANTIFIED_ASSEMBLY_COMPONENT_USAGE")
		qty := measure(f, argRef(a, 6))
		if qty <= 0 {
			res.Warnings = append(res.Warnings, fmt.Sprintf("usage #%d has no readable quantity, assuming 1", e.ID))
			qty = 1
		}
		addUse(e, a, qty)
	}

	var build func(pid int, qty float64, path map[int]bool) *Node
	build = func(pid int, qty float64, path map[int]bool) *Node {
		p := products[pid]
		n := &Node{PartNumber: p.pn, Name: p.name, Description: p.desc, Quantity: qty}
		if n.Name == "" {
			n.Name = p.pn
		}
		path[pid] = true
		for cid, q := range uses[pid] {
			if path[cid] {
				res.Warnings = append(res.Warnings, fmt.Sprintf("%s contains itself through %s; skipped", products[cid].pn, p.pn))
				continue
			}
			n.Children = append(n.Children, build(cid, q, path))
		}
		delete(path, pid)
		sort.Slice(n.Children, func(i, j int) bool { return n.Children[i].PartNumber < n.Children[j].PartNumber })
		return n
	}

	var rootIDs []int
	for pid := range products {
		if !isChild[pid] {
			rootIDs = append(rootIDs, pid)
		}
	}
	sort.Slice(rootIDs, func(i, j int) bool { return products[rootIDs[i]].pn < products[rootIDs[j]].pn })
	for _, pid := range rootIDs {
		res.Roots = append(res.Roots, build(pid, 1, map[int]bool{}))
	}
	if len(res.Roots) == 0 {
		return nil, fmt.Errorf("every product is used inside another one, so there is no top-level assembly")
	}
	return res, nil
}

func partArgs(e *step.Entity, typ string) []step.Value {
	for _, p := range e.Parts {
		if p.Type == typ {
			return p.Args
		}
	}
	return e.Args
}

func argStr(a []step.Value, i int) string {
	if i < len(a) && a[i].Kind == step.String {
		return a[i].Str
	}
	return ""
}

func argRef(a []step.Value, i int) int {
	if i < len(a) && a[i].Kind == step.Ref {
		return a[i].Ref
	}
	return -1
}

// measure reads the number out of a MEASURE_WITH_UNIT-style entity,
// e.g. #9=MEASURE_WITH_UNIT(COUNT_MEASURE(4.),#10).
func measure(f *step.File, id int) float64 {
	e, ok := f.Entities[id]
	if !ok || len(e.Args) == 0 {
		return 0
	}
	v := e.Args[0]
	if v.Kind == step.Typed && len(v.Items) > 0 {
		v = v.Items[0]
	}
	if v.Kind == step.Number {
		return v.Num
	}
	return 0
}
