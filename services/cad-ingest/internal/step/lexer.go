// Package step reads ISO 10303-21 ("STEP") exchange files, the plain-text
// format CATIA, NX and SolidWorks export assemblies to. It only parses the
// structure: entity instances, their types and their parameters. Geometry is
// left alone.
package step

import (
	"fmt"
	"strings"
)

type tokenKind int

const (
	tEOF     tokenKind = iota
	tKeyword           // PRODUCT, HEADER, DATA, ENDSEC ...
	tRef               // #123
	tString            // 'text'
	tNumber            // 12, -1.5E-3
	tEnum              // .T., .UNSPECIFIED.
	tLParen            // (
	tRParen            // )
	tComma             // ,
	tSemi              // ;
	tEquals            // =
	tDollar            // $ (omitted)
	tStar              // * (derived)
	tMagic             // ISO-10303-21 / END-ISO-10303-21
)

type token struct {
	kind tokenKind
	text string
	line int
}

type lexer struct {
	src  string
	pos  int
	line int
}

func newLexer(src string) *lexer { return &lexer{src: src, line: 1} }

func (l *lexer) errorf(format string, args ...any) error {
	return fmt.Errorf("line %d: %s", l.line, fmt.Sprintf(format, args...))
}

func (l *lexer) skipSpaceAndComments() {
	for l.pos < len(l.src) {
		c := l.src[l.pos]
		switch {
		case c == '\n':
			l.line++
			l.pos++
		case c == ' ' || c == '\t' || c == '\r':
			l.pos++
		case c == '/' && l.pos+1 < len(l.src) && l.src[l.pos+1] == '*':
			end := strings.Index(l.src[l.pos+2:], "*/")
			if end < 0 {
				l.pos = len(l.src)
				return
			}
			l.line += strings.Count(l.src[l.pos:l.pos+2+end], "\n")
			l.pos += end + 4
		default:
			return
		}
	}
}

// single maps one-byte punctuation to its token kind; zero means "not one".
var single = [256]tokenKind{'(': tLParen, ')': tRParen, ',': tComma, ';': tSemi, '=': tEquals, '$': tDollar, '*': tStar}

func (l *lexer) next() (token, error) {
	l.skipSpaceAndComments()
	if l.pos >= len(l.src) {
		return token{kind: tEOF, line: l.line}, nil
	}
	start, c := l.pos, l.src[l.pos]
	if k := single[c]; k != 0 {
		l.pos++
		return token{kind: k, text: l.src[start:l.pos], line: l.line}, nil
	}
	switch {
	case c == '#':
		l.pos++
		for l.pos < len(l.src) && isDigit(l.src[l.pos]) {
			l.pos++
		}
		if l.pos == start+1 {
			return token{}, l.errorf("expected digits after #")
		}
		return token{kind: tRef, text: l.src[start:l.pos], line: l.line}, nil
	case c == '\'':
		return l.lexString()
	case c == '.':
		end := strings.IndexByte(l.src[l.pos+1:], '.')
		if end < 0 {
			return token{}, l.errorf("unterminated enumeration")
		}
		l.pos += end + 2
		return token{kind: tEnum, text: l.src[start+1 : l.pos-1], line: l.line}, nil
	case isDigit(c) || c == '-' || c == '+':
		l.pos++
		for l.pos < len(l.src) && (isDigit(l.src[l.pos]) || strings.IndexByte(".eE+-", l.src[l.pos]) >= 0) {
			l.pos++
		}
		text := l.src[start:l.pos]
		if text == "ISO-10303-21" || strings.HasPrefix(text, "END-ISO") {
			return token{kind: tMagic, text: text, line: l.line}, nil
		}
		return token{kind: tNumber, text: text, line: l.line}, nil
	case isAlpha(c):
		for l.pos < len(l.src) && (isAlpha(l.src[l.pos]) || isDigit(l.src[l.pos]) || l.src[l.pos] == '-') {
			l.pos++
		}
		text := l.src[start:l.pos]
		if text == "ISO-10303-21" || text == "END-ISO-10303-21" {
			return token{kind: tMagic, text: text, line: l.line}, nil
		}
		return token{kind: tKeyword, text: strings.ToUpper(text), line: l.line}, nil
	}
	return token{}, l.errorf("unexpected character %q", c)
}

// lexString reads a STEP string. Quotes are doubled (”) and \X2\...\X0\
// carries UTF-16 hex, which CAD tools use for non-ASCII part names.
func (l *lexer) lexString() (token, error) {
	l.pos++ // opening quote
	var b strings.Builder
	for l.pos < len(l.src) {
		c := l.src[l.pos]
		if c == '\'' {
			if l.pos+1 < len(l.src) && l.src[l.pos+1] == '\'' {
				b.WriteByte('\'')
				l.pos += 2
				continue
			}
			l.pos++
			return token{kind: tString, text: decodeControl(b.String()), line: l.line}, nil
		}
		if c == '\n' {
			l.line++
		}
		b.WriteByte(c)
		l.pos++
	}
	return token{}, l.errorf("unterminated string")
}

func isDigit(c byte) bool { return c >= '0' && c <= '9' }
func isAlpha(c byte) bool { return c == '_' || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') }
