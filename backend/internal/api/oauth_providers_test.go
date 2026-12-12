package api

import (
	"encoding/base64"
	"encoding/json"
	"testing"
	"time"
)

func fakeIDToken(claims map[string]any) string {
	b, _ := json.Marshal(claims)
	return "eyJhbGciOiJSUzI1NiJ9." + base64.RawURLEncoding.EncodeToString(b) + ".sig"
}

func TestChessComIDTokenChecks(t *testing.T) {
	p := ChessCom{ClientID: "potatoes-client"}
	good := func() map[string]any {
		return map[string]any{
			"iss": chessComIssuer, "aud": "potatoes-client", "sub": "123", "nonce": "n1",
			"exp": time.Now().Add(time.Minute).Unix(), "preferred_username": "magnus",
			"email": "M@Example.com", "email_verified": true,
		}
	}
	if c, err := p.checkIDToken(fakeIDToken(good()), "n1"); err != nil || c.Username != "magnus" {
		t.Fatalf("good token: %v %v", c, err)
	}
	arr := good()
	arr["aud"] = []string{"other", "potatoes-client"}
	if _, err := p.checkIDToken(fakeIDToken(arr), "n1"); err != nil {
		t.Errorf("audience array: %v", err)
	}
	for name, mutate := range map[string]func(map[string]any){
		"issuer":   func(c map[string]any) { c["iss"] = "https://evil.example" },
		"audience": func(c map[string]any) { c["aud"] = "someone-else" },
		"expired":  func(c map[string]any) { c["exp"] = time.Now().Add(-time.Minute).Unix() },
		"nonce":    func(c map[string]any) { c["nonce"] = "replayed" },
		"subject":  func(c map[string]any) { c["sub"] = "" },
	} {
		c := good()
		mutate(c)
		if _, err := p.checkIDToken(fakeIDToken(c), "n1"); err == nil {
			t.Errorf("%s: accepted a bad token", name)
		}
	}
	if _, err := p.checkIDToken("not-a-jwt", "n1"); err == nil {
		t.Error("accepted garbage")
	}
}
