package assembly

import (
	"fmt"
	"strings"
	"testing"

	"github.com/egetaslicay/partwise/services/cad-ingest/internal/step"
)

// synthetic builds a flat-ish assembly: one root, n sub-assemblies, each
// with k fasteners, plus filler geometry so the entity mix looks like a
// real export (products are a small share of the file).
func synthetic(n, k, filler int) string {
	var b strings.Builder
	b.WriteString("ISO-10303-21;HEADER;FILE_NAME('big.stp','',(''),(''),'','bench','');FILE_SCHEMA(('AP242'));ENDSEC;DATA;\n")
	id := 1
	def := func(pn string) int {
		p, f, d := id, id+1, id+2
		fmt.Fprintf(&b, "#%d=PRODUCT('%s','%s','',());\n#%d=PRODUCT_DEFINITION_FORMATION('A','',#%d);\n#%d=PRODUCT_DEFINITION('design','',#%d,$);\n", p, pn, pn, f, p, d, f)
		id += 3
		return d
	}
	root := def("ROOT")
	bolt := def("BOLT")
	for i := 0; i < n; i++ {
		sub := def(fmt.Sprintf("SUB-%04d", i))
		fmt.Fprintf(&b, "#%d=NEXT_ASSEMBLY_USAGE_OCCURRENCE('','','',#%d,#%d,$);\n", id, root, sub)
		id++
		for j := 0; j < k; j++ {
			fmt.Fprintf(&b, "#%d=NEXT_ASSEMBLY_USAGE_OCCURRENCE('','','',#%d,#%d,$);\n", id, sub, bolt)
			id++
		}
	}
	for i := 0; i < filler; i++ {
		fmt.Fprintf(&b, "#%d=CARTESIAN_POINT('',(%d.5,-1.25E-2,3.));\n", id, i)
		id++
	}
	b.WriteString("ENDSEC;END-ISO-10303-21;\n")
	return b.String()
}

func TestSyntheticQuantities(t *testing.T) {
	f, err := step.Parse(synthetic(50, 8, 0))
	if err != nil {
		t.Fatal(err)
	}
	r, err := Extract(f)
	if err != nil {
		t.Fatal(err)
	}
	if len(r.Roots) != 1 || len(r.Roots[0].Children) != 50 {
		t.Fatalf("roots=%d children=%d", len(r.Roots), len(r.Roots[0].Children))
	}
	if q := r.Roots[0].Children[0].Children[0].Quantity; q != 8 {
		t.Fatalf("bolts per sub = %v", q)
	}
}

func BenchmarkParseAndExtract(b *testing.B) {
	src := synthetic(500, 20, 200_000)
	b.SetBytes(int64(len(src)))
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		f, err := step.Parse(src)
		if err != nil {
			b.Fatal(err)
		}
		if _, err := Extract(f); err != nil {
			b.Fatal(err)
		}
	}
}
