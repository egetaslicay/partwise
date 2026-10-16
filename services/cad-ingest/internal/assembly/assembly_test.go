package assembly

import (
	"os"
	"strings"
	"testing"

	"github.com/egetaslicay/partwise/services/cad-ingest/internal/step"
)

func load(t *testing.T, name string) *Result {
	t.Helper()
	src, err := os.ReadFile("../../testdata/" + name)
	if err != nil {
		t.Fatal(err)
	}
	f, err := step.Parse(string(src))
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	r, err := Extract(f)
	if err != nil {
		t.Fatalf("extract: %v", err)
	}
	return r
}

func child(t *testing.T, n *Node, pn string) *Node {
	t.Helper()
	for _, c := range n.Children {
		if c.PartNumber == pn {
			return c
		}
	}
	t.Fatalf("%s has no child %s", n.PartNumber, pn)
	return nil
}

func TestNAUOTree(t *testing.T) {
	r := load(t, "front_suspension_sw.step")
	if r.OriginatingSystem != "SolidWorks 2024" {
		t.Errorf("originating system = %q", r.OriginatingSystem)
	}
	if len(r.Roots) != 1 || r.Roots[0].PartNumber != "C1-3100" {
		t.Fatalf("roots = %+v", r.Roots)
	}
	root := r.Roots[0]
	if len(root.Children) != 3 {
		t.Fatalf("root children = %d, want 3", len(root.Children))
	}
	if q := child(t, root, "C1-3190").Quantity; q != 2 {
		t.Errorf("bolts in corner = %v, want 2 (two NAUOs)", q)
	}
	arm := child(t, root, "C1-3110")
	if arm.Description != "forged 6061-T6" {
		t.Errorf("description = %q", arm.Description)
	}
	if q := child(t, arm, "C1-3190").Quantity; q != 1 {
		t.Errorf("bolts in arm = %v, want 1", q)
	}
	child(t, arm, "C1-3130")
	if r.Stats.Products != 5 || r.Stats.Usages != 6 {
		t.Errorf("stats = %+v", r.Stats)
	}
	if len(r.Warnings) != 0 {
		t.Errorf("warnings = %v", r.Warnings)
	}
}

func TestQuantifiedUsage(t *testing.T) {
	r := load(t, "seat_rail_qacu.step")
	root := r.Roots[0]
	rail := child(t, root, "C1-6210")
	if rail.Quantity != 2 {
		t.Errorf("rails = %v, want 2", rail.Quantity)
	}
	if q := child(t, rail, "C1-6290").Quantity; q != 12 {
		t.Errorf("rivets = %v, want 12", q)
	}
}

func TestNoProducts(t *testing.T) {
	f, err := step.Parse("ISO-10303-21;HEADER;ENDSEC;DATA;#1=CARTESIAN_POINT('',(0.,0.,0.));ENDSEC;END-ISO-10303-21;")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := Extract(f); err == nil || !strings.Contains(err.Error(), "no PRODUCT") {
		t.Fatalf("err = %v", err)
	}
}

func TestDanglingUsageWarns(t *testing.T) {
	src := `ISO-10303-21;HEADER;ENDSEC;DATA;
#1=PRODUCT('X-1','X','',());
#2=PRODUCT_DEFINITION_FORMATION('A','',#1);
#3=PRODUCT_DEFINITION('','',#2,$);
#4=NEXT_ASSEMBLY_USAGE_OCCURRENCE('1','','',#3,#99,$);
ENDSEC;END-ISO-10303-21;`
	f, err := step.Parse(src)
	if err != nil {
		t.Fatal(err)
	}
	r, err := Extract(f)
	if err != nil {
		t.Fatal(err)
	}
	if len(r.Warnings) != 1 || !strings.Contains(r.Warnings[0], "#4") {
		t.Fatalf("warnings = %v", r.Warnings)
	}
}
