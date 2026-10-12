export default function NotFound() {
  return (
    <main className="public-main">
      <h1>Page introuvable</h1>
      <p className="lede">Ce lien n'est plus valide. Vérifiez le lien reçu par SMS ou prenez un nouveau rendez-vous.</p>
      <a className="btn" href="/">Prendre rendez-vous</a>
    </main>
  );
}
