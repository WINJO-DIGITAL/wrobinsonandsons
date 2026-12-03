// "Open now" chip: works out from the opening hours whether the shop is open, in UK time.
(() => {
  const el = document.querySelector('.open-status');
  if (!el) return;
  const days = el.dataset.days.split(',').map(Number);
  const [oh, om] = el.dataset.open.split(':').map(Number);
  const [ch, cm] = el.dataset.close.split(':').map(Number);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t).value;
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const today = names.indexOf(get('weekday'));
  const mins = Number(get('hour')) * 60 + Number(get('minute'));
  const openM = oh * 60 + om, closeM = ch * 60 + cm;
  let text, open = false;
  if (days.includes(today) && mins >= openM && mins < closeM) { text = 'Open now, until ' + el.dataset.close; open = true; }
  else if (days.includes(today) && mins < openM) text = 'Closed now, opens today at ' + el.dataset.open;
  else {
    let d = 1;
    while (d < 8 && !days.includes((today + d) % 7)) d++;
    const label = d === 1 ? 'tomorrow' : names[(today + d) % 7];
    text = 'Closed now, opens ' + label + ' at ' + el.dataset.open;
  }
  el.querySelector('.os-text').textContent = text;
  el.classList.add(open ? 'is-open' : 'is-closed');
  el.hidden = false;
})();
