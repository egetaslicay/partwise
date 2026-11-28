package step

import (
	"fmt"
	"slices"
	"strconv"
	"strings"
)

// ValueKind says what a parameter holds.
type ValueKind int

const (
	Omitted ValueKind = iota // $
	Derived                  // *
	String
	Number
	Enum
	Ref
	List
	Typed // e.g. LENGTH_MEASURE(1.5)
)

type Value struct {
	Kind  ValueKind
	Str   string  // String, Enum, Typed (type name)
	Num   float64 // Number
	Ref   int     // Ref
	Items []Value // List, Typed (the wrapped value)
}

// Entity is one instance from the DATA section, e.g. #12=PRODUCT(...).
// Complex instances like #5=(A()B()) keep each part in Parts, and Type/Args
// point at the first one.
type Entity struct {
	ID    int
	Type  string
	Args  []Value
	Parts []Part
	Line  int
}

type Part struct {
	Type string
	Args []Value
}

// Header holds the fields people care about from FILE_NAME and FILE_SCHEMA.
type Header struct {
	FileName          string
	Timestamp         string
	OriginatingSystem string
	Schema            string
}

type File struct {
	Header   Header
	Entities map[int]*Entity
	byType   map[string][]*Entity
}

// ByType returns entities of the given type (complex instances included),
// ordered by id. The index is built on first use.
func (f *File) ByType(typ string) []*Entity {
	if f.byType == nil {
		f.byType = map[string][]*Entity{}
		for _, e := range f.Entities {
			for _, p := range e.Parts {
				f.byType[p.Type] = append(f.byType[p.Type], e)
			}
		}
		for _, list := range f.byType {
			slices.SortFunc(list, func(a, b *Entity) int { return a.ID - b.ID })
		}
	}
	return f.byType[typ]
}

type parser struct {
	lex  *lexer
	tok  token
	peek *token
}

// Parse reads a whole STEP file.
func Parse(src string) (*File, error) {
	p := &parser{lex: newLexer(src)}
	if err := p.advance(); err != nil {
		return nil, err
	}
	f := &File{Entities: map[int]*Entity{}}
	if p.tok.kind != tMagic {
		return nil, fmt.Errorf("not a STEP file: expected ISO-10303-21 at line %d", p.tok.line)
	}
	for p.tok.kind != tEOF {
		switch {
		case p.tok.kind == tKeyword && p.tok.text == "HEADER":
			if err := p.parseHeader(&f.Header); err != nil {
				return nil, err
			}
		case p.tok.kind == tRef:
			e, err := p.parseInstance()
			if err != nil {
				return nil, err
			}
			if _, dup := f.Entities[e.ID]; dup {
				return nil, fmt.Errorf("line %d: duplicate entity #%d", e.Line, e.ID)
			}
			f.Entities[e.ID] = e
		default:
			if err := p.advance(); err != nil {
				return nil, err
			}
		}
	}
	return f, nil
}

func (p *parser) advance() error {
	if p.peek != nil {
		p.tok, p.peek = *p.peek, nil
		return nil
	}
	t, err := p.lex.next()
	if err != nil {
		return err
	}
	p.tok = t
	return nil
}

func (p *parser) expect(k tokenKind, what string) error {
	if p.tok.kind != k {
		return fmt.Errorf("line %d: expected %s, got %q", p.tok.line, what, p.tok.text)
	}
	return p.advance()
}

func (p *parser) parseHeader(h *Header) error {
	if err := p.advance(); err != nil { // HEADER
		return err
	}
	if err := p.expect(tSemi, ";"); err != nil {
		return err
	}
	for !(p.tok.kind == tKeyword && p.tok.text == "ENDSEC") {
		if p.tok.kind == tEOF {
			return fmt.Errorf("unterminated HEADER section")
		}
		if p.tok.kind != tKeyword {
			if err := p.advance(); err != nil {
				return err
			}
			continue
		}
		name := p.tok.text
		if err := p.advance(); err != nil {
			return err
		}
		args, err := p.parseArgs()
		if err != nil {
			return err
		}
		switch name {
		case "FILE_NAME":
			h.FileName = str(args, 0)
			h.Timestamp = str(args, 1)
			h.OriginatingSystem = str(args, 5)
		case "FILE_SCHEMA":
			if len(args) > 0 && args[0].Kind == List && len(args[0].Items) > 0 {
				h.Schema = args[0].Items[0].Str
			}
		}
		if err := p.expect(tSemi, ";"); err != nil {
			return err
		}
	}
	return p.advance()
}

func (p *parser) parseInstance() (*Entity, error) {
	line := p.tok.line
	id, err := strconv.Atoi(strings.TrimPrefix(p.tok.text, "#"))
	if err != nil {
		return nil, fmt.Errorf("line %d: bad id %q", line, p.tok.text)
	}
	if err := p.advance(); err != nil {
		return nil, err
	}
	if err := p.expect(tEquals, "="); err != nil {
		return nil, err
	}
	e := &Entity{ID: id, Line: line}
	if p.tok.kind == tLParen { // complex instance: (A(...) B(...))
		if err := p.advance(); err != nil {
			return nil, err
		}
		for p.tok.kind == tKeyword {
			name := p.tok.text
			if err := p.advance(); err != nil {
				return nil, err
			}
			args, err := p.parseArgs()
			if err != nil {
				return nil, err
			}
			e.Parts = append(e.Parts, Part{Type: name, Args: args})
		}
		if err := p.expect(tRParen, ")"); err != nil {
			return nil, err
		}
	} else {
		if p.tok.kind != tKeyword {
			return nil, fmt.Errorf("line %d: expected entity type, got %q", p.tok.line, p.tok.text)
		}
		name := p.tok.text
		if err := p.advance(); err != nil {
			return nil, err
		}
		args, err := p.parseArgs()
		if err != nil {
			return nil, err
		}
		e.Parts = []Part{{Type: name, Args: args}}
	}
	if len(e.Parts) == 0 {
		return nil, fmt.Errorf("line %d: empty instance #%d", line, id)
	}
	e.Type, e.Args = e.Parts[0].Type, e.Parts[0].Args
	return e, p.expect(tSemi, ";")
}

// parseArgs reads "( v, v, ... )" starting at the opening paren.
func (p *parser) parseArgs() ([]Value, error) {
	if err := p.expect(tLParen, "("); err != nil {
		return nil, err
	}
	var out []Value
	for p.tok.kind != tRParen {
		v, err := p.parseValue()
		if err != nil {
			return nil, err
		}
		out = append(out, v)
		if p.tok.kind == tComma {
			if err := p.advance(); err != nil {
				return nil, err
			}
		} else if p.tok.kind != tRParen {
			return nil, fmt.Errorf("line %d: expected , or ) got %q", p.tok.line, p.tok.text)
		}
	}
	return out, p.advance()
}

func (p *parser) parseValue() (Value, error) {
	t := p.tok
	switch t.kind {
	case tDollar:
		return Value{Kind: Omitted}, p.advance()
	case tStar:
		return Value{Kind: Derived}, p.advance()
	case tString:
		return Value{Kind: String, Str: t.text}, p.advance()
	case tEnum:
		return Value{Kind: Enum, Str: t.text}, p.advance()
	case tNumber:
		n, err := strconv.ParseFloat(t.text, 64)
		if err != nil {
			return Value{}, fmt.Errorf("line %d: bad number %q", t.line, t.text)
		}
		return Value{Kind: Number, Num: n}, p.advance()
	case tRef:
		id, _ := strconv.Atoi(strings.TrimPrefix(t.text, "#"))
		return Value{Kind: Ref, Ref: id}, p.advance()
	case tLParen:
		items, err := p.parseArgs()
		return Value{Kind: List, Items: items}, err
	case tKeyword:
		if err := p.advance(); err != nil {
			return Value{}, err
		}
		items, err := p.parseArgs()
		return Value{Kind: Typed, Str: t.text, Items: items}, err
	}
	return Value{}, fmt.Errorf("line %d: unexpected %q in parameter list", t.line, t.text)
}

func str(args []Value, i int) string {
	if i < len(args) && args[i].Kind == String {
		return args[i].Str
	}
	return ""
}
