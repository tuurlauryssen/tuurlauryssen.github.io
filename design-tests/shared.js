// Shared by the three test pages: EN/NL switch and the demo sign-up form.
{
  const setLang = nl => {
    document.documentElement.lang = nl ? 'nl' : 'en';
    document.querySelectorAll('[data-nl]').forEach(e => {
      e.dataset.en ??= e.textContent;
      e.textContent = nl ? e.dataset.nl : e.dataset.en;
    });
    const i = document.getElementById('email');
    if (i) i.placeholder = nl ? 'jouw@email.be' : 'your@email.com';
    document.dispatchEvent(new Event('lang'));
  };
  document.getElementById('lang')?.addEventListener('click', () => setLang(document.documentElement.lang !== 'nl'));
  document.getElementById('form')?.addEventListener('submit', e => {
    e.preventDefault();
    document.getElementById('note').textContent = document.documentElement.lang === 'nl'
      ? 'Zo zou het werken. Dit is een test, er is niets verstuurd.'
      : 'That is how it would feel. This is a test, nothing was sent.';
    document.dispatchEvent(new Event('subscribed'));
    e.target.reset();
  });
}
