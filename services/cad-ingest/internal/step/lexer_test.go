package step

import "testing"

func lexAll(t *testing.T, src string) []token {
	t.Helper()
	l := newLexer(src)
	var out []token
	for {
		tok, err := l.next()
		if err != nil {
			t.Fatal(err)
		}
		if tok.kind == tEOF {
			return out
		}
		out = append(out, tok)
	}
}

func TestLexEntityLine(t *testing.T) {
	toks := lexAll(t, `#12=PRODUCT('C1-4101','Lower control arm','',(#3)); /* comment */`)
	want := []tokenKind{tRef, tEquals, tKeyword, tLParen, tString, tComma, tString, tComma, tString, tComma, tLParen, tRef, tRParen, tRParen, tSemi}
	if len(toks) != len(want) {
		t.Fatalf("got %d tokens, want %d: %+v", len(toks), len(want), toks)
	}
	for i, k := range want {
		if toks[i].kind != k {
			t.Fatalf("token %d: got %v (%q), want %v", i, toks[i].kind, toks[i].text, k)
		}
	}
	if toks[4].text != "C1-4101" || toks[2].text != "PRODUCT" {
		t.Fatalf("bad token text: %+v", toks)
	}
}

func TestLexStringsAndNumbers(t *testing.T) {
	toks := lexAll(t, `'it''s' -1.5E-03 .T. $ * 'B\X2\00FC\X0\gel'`)
	if toks[0].text != "it's" {
		t.Errorf("doubled quote: %q", toks[0].text)
	}
	if toks[1].kind != tNumber || toks[1].text != "-1.5E-03" {
		t.Errorf("number: %+v", toks[1])
	}
	if toks[2].kind != tEnum || toks[2].text != "T" {
		t.Errorf("enum: %+v", toks[2])
	}
	if toks[3].kind != tDollar || toks[4].kind != tStar {
		t.Errorf("omitted/derived: %+v %+v", toks[3], toks[4])
	}
	if toks[5].text != "Bügel" {
		t.Errorf("\\X2\\ decode: %q", toks[5].text)
	}
}

func TestLexTracksLines(t *testing.T) {
	l := newLexer("ISO-10303-21;\n/* a\nb */\n#1=X();")
	for {
		tok, _ := l.next()
		if tok.kind == tRef {
			if tok.line != 4 {
				t.Fatalf("ref on line %d, want 4", tok.line)
			}
			return
		}
	}
}

func TestLexUnterminatedString(t *testing.T) {
	_, err := newLexer(`'abc`).next()
	if err == nil {
		t.Fatal("expected error")
	}
}
