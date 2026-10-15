package step

import (
	"strconv"
	"strings"
	"unicode/utf16"
)

// decodeControl handles the escape directives part names actually use:
// \X2\<utf-16 hex>\X0\ (BMP characters) and \S\<char> (Latin-1 high half).
// Anything else is left as written.
func decodeControl(s string) string {
	if !strings.Contains(s, `\`) {
		return s
	}
	var out strings.Builder
	for i := 0; i < len(s); {
		switch {
		case strings.HasPrefix(s[i:], `\X2\`):
			end := strings.Index(s[i+4:], `\X0\`)
			if end < 0 {
				out.WriteString(s[i:])
				return out.String()
			}
			hex := s[i+4 : i+4+end]
			var units []uint16
			for j := 0; j+4 <= len(hex); j += 4 {
				v, err := strconv.ParseUint(hex[j:j+4], 16, 16)
				if err != nil {
					break
				}
				units = append(units, uint16(v))
			}
			out.WriteString(string(utf16.Decode(units)))
			i += 4 + end + 4
		case strings.HasPrefix(s[i:], `\S\`) && i+3 < len(s):
			out.WriteRune(rune(s[i+3]) + 128)
			i += 4
		default:
			out.WriteByte(s[i])
			i++
		}
	}
	return out.String()
}
