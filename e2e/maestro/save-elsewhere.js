// Saves a film like another device of the same person.
const server = "http://localhost:3000";

const signIn = http.post(`${server}/api/auth/sign-in/email`, {
  // The server accepts sign-ins only from the app or its own pages.
  headers: { "content-type": "application/json", origin: "popcue://" },
  body: JSON.stringify({ email: "test@example.com", password: PASSWORD }),
});
if (!signIn.ok) {
  throw new Error(`Signing in failed with status ${signIn.status}`);
}
const [cookie] = signIn.headers["set-cookie"].split(";");

const saved = http.put(`${server}/api/watchlist/${FILM}`, { headers: { cookie }, body: "" });
if (!saved.ok) {
  throw new Error(`Saving the film failed with status ${saved.status}`);
}
