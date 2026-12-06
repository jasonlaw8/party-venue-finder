'use strict';
const form = document.querySelector('#draft');
const preview = document.querySelector('#preview');
const notice = document.querySelector('#notice');
const output = document.querySelector('#output');
const storageKey = 'pvf-event-brief-v1';
const fields = ['event', 'guests', 'city', 'date', 'budget', 'notes'];

function values() {
  return Object.fromEntries(fields.map(name => [name, form.elements[name].value.trim()]));
}
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved) for (const name of fields) {
    if (typeof saved[name] === 'string') form.elements[name].value = saved[name];
  }
} catch { /* The form works when browser storage is unavailable. */ }
form.addEventListener('input', () => {
  form.elements.city.setCustomValidity('');
  try { localStorage.setItem(storageKey, JSON.stringify(values())); }
  catch { notice.textContent = 'Browser storage is unavailable. Download your brief before leaving.'; }
});
form.addEventListener('submit', event => {
  event.preventDefault();
  const draft = values();
  if (!draft.city) {
    form.elements.city.setCustomValidity('Enter a city or neighborhood.');
    form.elements.city.reportValidity();
    return;
  }
  output.textContent = [
    'Event: ' + draft.event, 'Guests: ' + draft.guests, 'Location: ' + draft.city,
    'Dates: ' + (draft.date || 'Flexible'), 'Budget: ' + (draft.budget || 'Please quote'),
    'Requirements: ' + (draft.notes || 'None specified'),
    'Please quote availability, total cost including mandatory fees, deposit, and cancellation terms.'
  ].join('\n\n');
  notice.textContent = '';
  form.hidden = true;
  preview.hidden = false;
  document.querySelector('#preview-title').focus();
});
document.querySelector('#download').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([output.textContent + '\n'], {type: 'text/plain;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'event-brief.txt';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
document.querySelector('#edit').addEventListener('click', () => {
  preview.hidden = true;
  form.hidden = false;
  form.elements.event.focus();
});
document.querySelector('#clear').addEventListener('click', () => {
  if (fields.slice(1).some(name => form.elements[name].value) && !window.confirm('Clear this event draft from this browser?')) return;
  form.reset();
  form.elements.city.setCustomValidity('');
  try { localStorage.removeItem(storageKey); } catch { /* Storage may be disabled. */ }
  notice.textContent = 'Draft cleared.';
  form.elements.event.focus();
});
