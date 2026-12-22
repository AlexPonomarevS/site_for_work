const token = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
const form = document.querySelector('form'),
  button = form.querySelector('button'),
  statusText = document.querySelector('[role=status]');
if (/^[A-Za-z0-9_-]{43}$/.test(token)) button.disabled = false;
else statusText.textContent = 'Откройте ссылку из письма.';
form.onsubmit = async (event) => {
  event.preventDefault();
  const password = form.querySelector('input')?.value;
  if (password && new TextEncoder().encode(password).length > 72) {
    statusText.textContent = 'Пароль превышает 72 байта.';
    return;
  }
  button.disabled = true;
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password }),
    });
    if (!response.ok) throw Error();
    const { resetDelivery } = await response.json();
    form.remove();
    statusText.textContent =
      resetDelivery === 'FAILED'
        ? 'Email изменён. Повторите восстановление через администратора.'
        : resetDelivery
          ? 'Откройте письмо для установки пароля.'
          : 'Готово. Теперь можно войти.';
  } catch {
    statusText.textContent =
      'Проверьте данные и срок ссылки или обратитесь к администратору.';
    button.disabled = false;
  }
};
