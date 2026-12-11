package auth

import "context"

// UserFrom returns the user that Require stored on the request.
func UserFrom(ctx context.Context) (User, bool) {
	u, ok := ctx.Value(ctxKey{}).(User)
	return u, ok
}
