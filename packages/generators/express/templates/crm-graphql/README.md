## Query CRM data with GraphQL

Sign in through the REST API and save the session cookie in `cookies.txt` (use
`curl -c cookies.txt` on the login request). GraphQL uses that same session.
To fetch the first two companies belonging to the signed-in user:

```sh
curl -b cookies.txt http://localhost:4000/graphql \
  -H 'Content-Type: application/json' \
  -H 'x-csrf-protection: 1' \
  --data '{"query":"{ companies(limit:2) { companies { id name } next } }"}'
```
