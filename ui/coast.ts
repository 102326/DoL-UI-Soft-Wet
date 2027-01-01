import {html} from 'lit'

export const coast=html`
  <svg class="coast" aria-hidden="true" viewBox="0 0 480 142" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="#1a2b42"/><stop offset=".66" stop-color="#607e98"/><stop offset="1" stop-color="#dbad89"/>
      </linearGradient>
      <linearGradient id="sea" x2="0" y2="1">
        <stop stop-color="#506d86"/><stop offset="1" stop-color="#1d3042"/>
      </linearGradient>
      <radialGradient id="glow">
        <stop stop-color="#ffdc9a" stop-opacity=".82"/><stop offset="1" stop-color="#ffc592" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <path fill="url(#sky)" d="M0 0h480v104H0z"/>
    <circle cx="339" cy="80" r="118" fill="url(#glow)"/>
    <circle cx="339" cy="80" r="14" fill="#ffebc8"/>
    <path fill="#f9e5cb" opacity=".3" d="m177 66 67-2 22 2 32 1-59 1Zm211 5 39-3 42 4-41-1Zm-84 15 44-1 18 2Z"/>
    <path fill="#34445a" d="m0 65 42-8 62 26 59-9 54 17 54 5 19 8H0zm351 40 48-15 13 1 39-19 29-5v40Z"/>
    <path fill="url(#sea)" d="M0 102h480v40H0z"/>
    <path fill="#fedbad" opacity=".75" d="M317 103h48l-25 2zm7 5h23l-8 2zm-13 6 32-2 19 2zm21 3h27l-28 2zm-12 8 20-2 9 2z"/>
    <path fill="#afcde1" opacity=".55" d="m113 113 88-2-36 2zm118-7 43-1-7 1zm-23 26 51-2-11 2zm173-19 84-2-64 2z"/>
    <path fill="#142331" d="m0 72 21 13 57 9 14-6 46 3 13 12 16 2 18 10 37 6-69 3 11 4-80 14H0zm480 29-39 7-14 12-31 3-56 19h140z"/>
    <path fill="#f6dec1" d="m104 92 5-41h10l5 41Z"/>
    <path fill="#283343" d="M114 51h5l5 41h-9zM105 49h18v5h-18zm0-10 9-8 9 8zM98 94v-9h30v9z"/>
    <path fill="#ecbd81" d="M108 40h12v9h-12Z"/>
    <circle cx="114" cy="45" r="24" fill="url(#glow)"/>
    <path d="M198 44q7-1 10 4 3-6 9-6m13-10q4-1 7 3 2-4 7-4m-13 21q4 0 6 3 1-3 6-4" fill="none" stroke="#1c2a3a" stroke-linecap="round" stroke-width="1.6"/>
  </svg>
`
