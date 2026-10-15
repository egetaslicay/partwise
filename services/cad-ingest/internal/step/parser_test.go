package step

import "testing"

const tiny = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('test'),'2;1');
FILE_NAME('bracket.stp','2026-11-02T10:00:00',('ege'),(''),'','SOLIDWORKS 2024','');
FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 3 1 1 }'));
ENDSEC;
DATA;
#1=PRODUCT('BRK-01','Bracket','',(#2));
#2=PRODUCT_CONTEXT('',#3,'mechanical');
#3=APPLICATION_CONTEXT('automotive design');
#4=MEASURE_WITH_UNIT(LENGTH_MEASURE(2.5),#5);
#5=(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.));
#6=CARTESIAN_POINT('',(0.,-1.5E1,3.));
#7=SHAPE_REPRESENTATION('',(),$);
ENDSEC;
END-ISO-10303-21;
`

func TestParseHeaderAndEntities(t *testing.T) {
	f, err := Parse(tiny)
	if err != nil {
		t.Fatal(err)
	}
	if f.Header.FileName != "bracket.stp" || f.Header.OriginatingSystem != "SOLIDWORKS 2024" {
		t.Fatalf("header: %+v", f.Header)
	}
	if f.Header.Schema != "AUTOMOTIVE_DESIGN { 1 0 10303 214 3 1 1 }" {
		t.Fatalf("schema: %q", f.Header.Schema)
	}
	if len(f.Entities) != 7 {
		t.Fatalf("got %d entities", len(f.Entities))
	}
	p := f.Entities[1]
	if p.Type != "PRODUCT" || p.Args[0].Str != "BRK-01" || p.Args[3].Items[0].Ref != 2 {
		t.Fatalf("product: %+v", p)
	}
}

func TestParseTypedAndComplex(t *testing.T) {
	f, _ := Parse(tiny)
	m := f.Entities[4]
	if m.Args[0].Kind != Typed || m.Args[0].Str != "LENGTH_MEASURE" || m.Args[0].Items[0].Num != 2.5 {
		t.Fatalf("typed: %+v", m.Args[0])
	}
	u := f.Entities[5]
	if len(u.Parts) != 3 || u.Parts[2].Type != "SI_UNIT" || u.Parts[2].Args[0].Str != "MILLI" {
		t.Fatalf("complex: %+v", u)
	}
	if got := len(f.ByType("NAMED_UNIT")); got != 1 {
		t.Fatalf("ByType on complex part: %d", got)
	}
	pt := f.Entities[6].Args[1].Items
	if pt[1].Num != -15 {
		t.Fatalf("coordinates: %+v", pt)
	}
	if f.Entities[7].Args[2].Kind != Omitted {
		t.Fatal("expected omitted value")
	}
}

func TestParseErrors(t *testing.T) {
	cases := map[string]string{
		"not step": "hello",
		"dup id":   "ISO-10303-21;\nDATA;\n#1=A();\n#1=B();\nENDSEC;",
		"bad args": "ISO-10303-21;\nDATA;\n#1=A('x' 'y');\nENDSEC;",
		"no semi":  "ISO-10303-21;\nDATA;\n#1=A()\n#2=B();",
	}
	for name, src := range cases {
		if _, err := Parse(src); err == nil {
			t.Errorf("%s: expected an error", name)
		}
	}
}
