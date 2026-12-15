const paths = {
  home: '<path d="M1 11 12 1l11 10-2 2-2-1.7V22h-5v-7h-4v7H5V11.3L3 13z"/>',
  hint: '<path d="M12 1a8 8 0 0 0-5 14.25L8 18h8l1-2.75A8 8 0 0 0 12 1Zm-4 19h8l-2 3h-4z"/>',
  book: '<path d="M2 3q6-1 9 2v16q-3-3-9-2zm20 0q-6-1-9 2v16q3-3 9-2z"/>',
  expand:
    '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  contract:
    '<path d="M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  settings:
    '<path fill-rule="evenodd" d="M10 1h4l.8 3 1.9.8 2.8-1.4 2.1 3-1.5 2.4.7 1.8 3 .8v3.2l-3 .8-.8 1.8 1.2 2-2.9 2.8-2.4-1.4-1.6.6-.8 2.8H10l-.8-3-1.8-.7-2.6 1.3L2.1 19l1.5-2.7-.8-1.8L0 14v-4l3-.8.7-1.8-1.4-2.5 2.8-2.6 2.5 1.4L9 3.2zM12 8a4.3 4.3 0 1 0 .01 8.6A4.3 4.3 0 0 0 12 8"/>',
  sound:
    '<path d="M1 8h4l7-6v20l-7-6H1z"/><path d="M15 8q4 4 0 8M18.5 4.5q7 7.5 0 15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>',
  mute: '<path d="M1 8h4l7-6v20l-7-6H1z"/><path d="m16 9 6 6m0-6-6 6" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>',
  pause:
    '<rect x="4" y="3" width="6" height="18" rx="2"/><rect x="14" y="3" width="6" height="18" rx="2"/>',
  close:
    '<path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
  star: '<path d="M10.4 2.5Q12-1 13.6 2.5L16 7.3l5.5.8q3.4.5 1 3l-4 4 .9 5.5q.5 3.3-2.5 1.8L12 19.8l-5 2.6q-3 1.5-2.4-1.8l.9-5.5-4-4q-2.4-2.5 1-3L8 7.3z"/>'
}
export const icon = (name) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + paths[name] + '</svg>'
export const stars = (count) =>
  '<span class="stars" aria-label="' +
  count +
  ' stars">' +
  [1, 2, 3]
    .map((n) => '<i class="' + (n <= count ? 'lit' : '') + '">' + icon('star') + '</i>')
    .join('') +
  '</span>'
