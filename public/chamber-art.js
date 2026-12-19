// The chamber at moonrise. All coordinates, lights and constellations are fixed artwork.
/** @param {number} count @param {(i: number) => string} draw */
const line = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');

const paint = `<defs>
  <linearGradient id="cv-evening" x2="0" y2="1">
    <stop stop-color="#12132b"/><stop offset=".31" stop-color="#373066"/>
    <stop offset=".64" stop-color="#bc83ab"/><stop offset="1" stop-color="#ffbc91"/>
  </linearGradient>
  <radialGradient id="cv-moonlight">
    <stop stop-color="#ffe4ae"/><stop offset=".27" stop-color="#ffbd98" stop-opacity=".73"/>
    <stop offset=".62" stop-color="#e790b8" stop-opacity=".27"/><stop offset="1" stop-color="#ab78c9" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="cv-pearl" cx=".28" cy=".18" r=".9">
    <stop stop-color="#ffffea"/><stop offset=".69" stop-color="#ffe7b0"/><stop offset="1" stop-color="#ffb584"/>
  </radialGradient>
  <linearGradient id="cv-haze" x2="0" y2="1">
    <stop stop-color="#cca9ff" stop-opacity="0"/><stop offset="1" stop-color="#85efdb" stop-opacity=".55"/>
  </linearGradient>
  <linearGradient id="cv-snow">
    <stop stop-color="#8777b3"/><stop offset=".62" stop-color="#dfacc8"/><stop offset="1" stop-color="#ffc89e"/>
  </linearGradient>
  <linearGradient id="cv-lake" x2="0" y2="1">
    <stop stop-color="#af86b3"/><stop offset=".36" stop-color="#7665a4"/><stop offset="1" stop-color="#302f59"/>
  </linearGradient>
  <linearGradient id="cv-copper">
    <stop stop-color="#ffdc9a"/><stop offset=".09" stop-color="#d88965"/><stop offset=".26" stop-color="#875278"/>
    <stop offset=".56" stop-color="#533d69"/><stop offset=".88" stop-color="#312956"/><stop offset="1" stop-color="#171939"/>
  </linearGradient>
  <linearGradient id="cv-marble">
    <stop stop-color="#ffd59c"/><stop offset=".19" stop-color="#eca486"/><stop offset=".55" stop-color="#b67784"/>
    <stop offset=".74" stop-color="#825b7c"/><stop offset="1" stop-color="#493962"/>
  </linearGradient>
  <linearGradient id="cv-column">
    <stop stop-color="#ffdfaa"/><stop offset=".26" stop-color="#ffbc89"/><stop offset=".62" stop-color="#bc7983"/>
    <stop offset=".88" stop-color="#70466c"/><stop offset="1" stop-color="#ffbd78"/>
  </linearGradient>
  <linearGradient id="cv-amber" x2="0" y2="1">
    <stop stop-color="#fb8252"/><stop offset=".44" stop-color="#ffd179"/><stop offset="1" stop-color="#fff5a9"/>
  </linearGradient>
  <radialGradient id="cv-lamp">
    <stop stop-color="#fff4b1"/><stop offset=".18" stop-color="#ffc658" stop-opacity=".85"/>
    <stop offset=".52" stop-color="#ff9d4c" stop-opacity=".36"/><stop offset="1" stop-color="#ff782c" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="cv-rock" x2="0" y2="1">
    <stop stop-color="#64446a"/><stop offset=".5" stop-color="#35294e"/><stop offset="1" stop-color="#181a37"/>
  </linearGradient>
  <path id="cv-star" d="M0-5Q.5-.6 4 0Q.5.6 0 5Q-.5.6-4 0Q-.5-.6 0-5" fill="#fff5c3"/>
  <path id="cv-fir" d="M0-50L-4-35L-2-36L-7-27L-3-29L-10-19L-5-21L-9-15L-6-16L-13-7L-1-10V0H1V-10L12-8L6-16L9-15L4-22L9-20L4-28L6-27L3-34L4-33Z"/>
  <g id="cv-beacon">
    <path d="M-1.6 0H1.6V10H-1.6Z" fill="#342340"/>
    <path d="M-2 0L-3-6L0-9L3-6L2 0Z" fill="#ffb94e" stroke="#573053"/>
    <circle cy="-4" r="13" fill="url(#cv-lamp)"/><circle cy="-4" r="1.6" fill="#fffad8"/>
  </g>
</defs>`;

// Batch the distant pinpricks into one path per brightness.
const stars = line(3, group => {
  const dust = line(71, i => {
    const n = group * 71 + i;
    const x = (n * 719 + 51) % 1097, y = (n * n * 29 + n * 71 + 13) % 157;
    return `M${x} ${y}h.1`;
  });
  return `<path d="${dust}" stroke="#fff4ef" stroke-linecap="round" stroke-width="${[.85, 1.3, 1.75][group]}" opacity="${[.4, .57, .81][group]}"/>`;
});

const sky = `<path fill="url(#cv-evening)" d="M0 0H1100V300H0Z"/>
  <g fill="url(#cv-haze)">
    <path opacity=".34" d="M38 5Q353-37 524 0T886 0C631 109 555 0 331 43Q166 88 38 5"/>
    <path opacity=".27" d="M0 10Q472 34 651 0L793 0C627 74 497 8 253 90Q109 129 0 94Z"/>
    <path opacity=".51" d="M757 0H1100V54C1041-26 988 95 840 70Q919 58 927 22Z"/>
  </g>
  ${stars}
  <g fill="#e1dcff" opacity=".77">
    <path d="M505 95L545 63L585 74L603 42L635 58L689 32" fill="none" stroke="#e4dcff" stroke-width=".75" opacity=".5"/>
    <circle cx="545" cy="63" r="2"/><circle cx="585" cy="74" r="1.5"/><circle cx="635" cy="58" r="1.7"/>
    <path d="M1001 51L1023 34L1058 48L1034 61Z" fill="none" stroke="#dfdefa" stroke-width=".6" opacity=".48"/>
    <circle cx="1023" cy="34" r="1.9"/><circle cx="1034" cy="61" r="1.3"/><circle cx="1001" cy="51" r="1.5"/>
  </g>
  <g class="civic-starlight">
    <use href="#cv-star" x="505" y="95"/><use href="#cv-star" x="603" y="42"/><use href="#cv-star" x="689" y="32"/>
    <use href="#cv-star" x="961" y="25"/><use href="#cv-star" x="1058" y="48"/><use href="#cv-star" x="694" y="129"/>
  </g>
  <ellipse cx="786" cy="109" rx="279" ry="192" fill="url(#cv-moonlight)"/>
  <circle cx="784" cy="86" r="77" fill="url(#cv-moonlight)"/>
  <circle cx="784" cy="86" r="49" fill="url(#cv-pearl)" stroke="#ffedc3" stroke-width="1.3"/>
  <g fill="#fcb581" opacity=".28">
    <path d="M799 46Q809 55 807 61Q807 69 813 70Q822 70 825 80Q818 51 799 46M743 94Q743 85 751 87T759 100Q762 110 751 110Q745 108 743 94"/>
    <circle cx="790" cy="53" r="3.3"/><circle cx="753" cy="69" r="5.6"/><circle cx="770" cy="110" r="4"/>
    <circle cx="812" cy="89" r="8"/><circle cx="797" cy="78" r="2"/>
  </g>
  <g fill="#ffd7cc">
    <path opacity=".28" d="M571 113Q603 106 631 108Q637 104 664 110L734 113Q714 117 681 115L644 116Z"/>
    <path opacity=".39" d="M710 93Q736 86 750 90Q763 81 778 93L811 94Q793 98 764 96L683 96Z"/>
    <path opacity=".41" d="M681 124L751 119Q774 114 793 119Q819 104 850 121L936 124Z"/>
    <path opacity=".26" d="M920 90L968 85Q992 73 1013 80Q1032 73 1057 84L1100 85V90ZM365 84Q422 79 450 79Q474 72 493 81L557 84Z"/>
  </g>`;

/** @param {number} x @param {number} y @param {number} size */
const fir = (x, y, size) => `<use href="#cv-fir" transform="translate(${x} ${y}) scale(${size.toFixed(2)})"/>`;

const valley = `<path fill="#9874a5" d="M0 143L398 112L522 159L581 139L607 151L645 130L671 154L682 148L704 161L740 126L749 132L765 115L793 138L804 131L838 146L985 113L1100 88V223H0Z"/>
  <path fill="#e6a99f" d="M697 167L740 126L736 136L745 134L728 145L725 144ZM744 138L765 115L758 135L749 136L736 145ZM768 121L793 138L777 134Z"/>
  <path fill="#67588e" d="M0 122L315 132L467 98L502 117L519 110L542 130L574 112L599 133L622 125L664 163L693 153L746 181L821 158L916 141L955 108L981 119L1029 92L1052 110L1100 89V222H0Z"/>
  <path fill="url(#cv-snow)" d="M467 98L499 116L482 113L486 123L474 111L468 115L461 110L442 115ZM531 137L574 112L601 134L622 125L659 160L622 141L621 148L607 139L590 147L595 138L581 136L575 122L569 130L563 128L557 136L550 133ZM979 120L1029 92L1018 108L1012 107L1004 117L1001 113Z"/>
  <path fill="#484371" d="M0 131L294 96L389 141L439 125L502 158L529 149L583 156L619 178L652 171L669 179L683 176L702 188L752 196L836 169L901 175L960 150L1009 159L1056 137L1100 133V224H0Z"/>
  <path fill="#242b52" d="M0 131L399 136L473 173L516 166Q545 159 602 184Q648 175 672 193L746 207L979 181L1100 132V221H0Z"/>
  <g fill="#242b52">${line(50, i => fir(467 + i * 4, 185 + Math.round(.105 * i * (i % 3 + 1)), .32 + .04 * (i * 13 % 8)))}</g>
  <g fill="#35315c">
    <path d="M612 208V193H644V187H648L652 169L656 187H660V195H676V190L689 182L701 191V199H713V195L720 189L728 196V205L756 208Z"/>
    <path d="M703 202V180L707 164L711 179V201Z"/>
  </g>
  <path d="M651 188h2m53-7h2M635 197h2m8-1h1m8 1h2m11 1h2m9-3h3m8 0h2m6 1h2m6-4h3m6 7h3m4-1h2m10 4h3" stroke="#ffca7e" stroke-width="2"/>
  <path fill="url(#cv-lake)" d="M0 205H1100V300H0Z"/>
  <ellipse cx="770" cy="207" rx="132" ry="41" fill="url(#cv-moonlight)" opacity=".6"/>
  <path fill="#2a2a4e" d="M0 200L664 199Q710 200 756 205L639 207L697 211L0 219Z"/>
  <path fill="none" stroke="#dec1f2" stroke-linecap="round" opacity=".43" d="${line(44, i => `M${490 + i * 107 % 365} ${209 + i * 33 % 86}h${4 + i * 29 % 34}`)}"/>
  <path stroke="#ffe0a6" stroke-width="1.5" stroke-linecap="round" opacity=".84" d="M752 207h47m-38 3h54m-66 3h38m-27 4h39m-28 4h54m-79 4h33m-49 4h13m17 1h46m-25 5h31m-60 2h13m-33 4h53m-23 4h39m-56 4h24m-59 8h29m10 2h41m-45 8h17m-53 4h13m4 8h44"/>
  <path fill="#29264a" d="M0 216L537 212L560 220L595 224L640 240L679 243L705 250L590 251L0 266Z"/>
  <g fill="#29264a">${line(25, i => fir(469 + i * 8, 217 + i * 2, .42 + (i * 7 % 13) / 17))}</g>`;

// At the sides of the circular gallery the spacing and height fall away in perspective.
const hall = `<defs>
  <g id="cv-arch">
    <path d="M-8 0V-30A8 8 0 0 1 8-30V0Z" fill="url(#cv-amber)" stroke="#d78a6b" stroke-width="2"/>
    <path d="M-8-27H8M0-38V0M-4-27V0M4-27V0" fill="none" stroke="#ab5659" stroke-width=".8"/>
    <circle cy="-12" r="20" fill="url(#cv-lamp)" opacity=".55"/>
  </g>
  <g id="cv-pillar">
    <path fill="url(#cv-column)" d="M-4-48H4L5 0H-5Z"/>
    <path stroke="#633852" stroke-width=".72" opacity=".62" d="M-3-47L-3.6 0M-1-47L-1.3 0M1-47L1.3 0M3-47L3.6 0"/>
    <path fill="url(#cv-marble)" d="M-7-51H7L5-46H-5ZM-7 0H7V4H-7Z"/>
    <path stroke="#ffc476" stroke-width="1.5" d="M-6 0H6M-5-3H5M-4.5-46H4.5M-7-51H7"/>
    <path stroke="#8c4858" d="M-6 2H6M-5-45H5M-7-50H7"/>
    <circle cx="-5" cy="-49" r="1.6" fill="#ffe5aa"/>
    <circle cx="5" cy="-49" r="1.6" fill="#f3a268"/>
  </g>
</defs>
<g transform="translate(905 0)">
  <path fill="url(#cv-rock)" d="M-94 184H94V211Q0 239-94 211Z"/>
  <path fill="url(#cv-copper)" d="M-85 127Q-82 80-10 65H10Q82 80 85 127Z" stroke="#ffc688" stroke-width="1.6"/>
  <path d="M-85 127Q-82 80-10 65L-4 66Q-61 80-63 127Z" fill="#ffb57d" opacity=".2"/>
  <path fill="none" stroke="#fbb67c" stroke-width="1.2" d="${[-76,-60,-34,0,34,60,76].map(x => `M${x*.12} 66Q${x*.97} 84 ${x} 127`).join('')}"/>
  <path d="M-76 102Q0 93 76 102M-83 116Q0 103 83 116" stroke="#ecad83" stroke-width=".8" opacity=".55" fill="none"/>
  <path d="M-15 69H15L11 64H-11ZM-9 64V51H9V64" fill="url(#cv-marble)" stroke="#eca16e"/>
  <path d="M-7 62V54M-3 62V54M2 62V54M6 62V54" stroke="#ffda80" stroke-width="2.3"/>
  <path d="M-12 51Q-10 44 0 42Q10 44 12 51Z" fill="url(#cv-copper)" stroke="#ffc88f"/>
  <path d="M0 42V32" stroke="#ffc773" stroke-width="1.5"/>
  <circle cy="33" r="3" fill="#ffdc89"/>
  <path d="M-96 129Q0 113 96 129L91 138V192Q0 206-91 192V138Z" fill="#532f52"/>
  <g transform="translate(0 191)">
    ${[-82,-68,-42,-21,0,21,42,68,82].map(x => `<use href="#cv-arch" transform="translate(${x} ${-Math.floor(x*x/750)}) scale(${Math.abs(x) > 60 ? .72 : 1} 1.08)"/>`).join('')}
  </g>
  <path d="M-95 124Q0 108 95 124L93 131Q0 119-93 131ZM-92 133Q0 121 92 133V143Q0 130-92 143Z" fill="url(#cv-marble)"/>
  <path d="M-96 124Q0 107 96 124M-93 130Q0 118 93 130M-93 143Q0 130 93 143" stroke="#ffcc81" stroke-width="1.8" fill="none"/>
  <path d="M-85 134V140M-79 133V139M-72 132V138M-65 132V138M65 132V138M72 132V138M79 133V139M85 134V140" stroke="#6b425c" stroke-width="3"/>
  <path fill="url(#cv-marble)" d="M-96 186Q0 198 96 186V197Q0 213-96 197Z"/>
  <path stroke="#ffcf89" stroke-width="2" d="M-98 186Q0 198 98 186M-99 193Q0 208 99 193M-101 198Q0 215 101 198" fill="none"/>
  ${[-90,-76,-57,-35,-12,12,35,57,76,90].map(x => `<use href="#cv-pillar" transform="translate(${x} ${Math.abs(x)>60?186:193}) scale(${Math.abs(x) > 60 ? .78 : 1} ${Math.abs(x) > 60 ? .86 : .95})"/>`).join('')}
  <path d="M-66 132L0 101L66 132V145H-66Z" fill="url(#cv-marble)" stroke="#4a2d4d" stroke-width="1.2"/>
  <path d="M-54 131L0 107L54 131Z" fill="#5a385a" stroke="#ffcb86" stroke-width="1.5"/>
  <path d="M-69 132L0 100L69 132M-67 133H67M-68 145H68" stroke="#ffdb9a" stroke-width="2.5" fill="none"/>
  <path d="M-65 136H65M-66 143H66" stroke="#714361" stroke-width="1.5"/>
  <path d="M-60 140H61" stroke="#ffbd72" stroke-width="3.6" stroke-dasharray="3 5"/>
  <path fill="#d99067" d="M-44 129L-13 117L-19 123L-32 129L-23 127L-11 122L-15 127L-22 129ZM44 129L13 117L19 123L32 129L23 127L11 122L15 127L22 129Z"/>
  <circle cy="121" r="9" stroke="#ffcb83" fill="#424063"/>
  <path d="M0 128C-14 120-4 112 0 118C4 112 14 120 0 128" fill="#ffda85"/>
  <path fill="url(#cv-marble)" d="M-70 196H70L89 218H-89Z"/>
  <path d="M-72 198H72M-75 202H75M-79 206H79M-82 210H82M-86 214H86M-89 218H89" stroke="#ffcc86" stroke-width="2"/>
  <path d="M-80 206L-71 194H-61L-70 208L-103 220H-109ZM80 206L71 194H61L70 208L103 220H109Z" fill="url(#cv-marble)" stroke="#ffbd75"/>
  <use href="#cv-beacon" x="-67" y="185"/><use href="#cv-beacon" x="67" y="185"/>
</g>`;

const hill = `<path d="M704 300L742 277L766 270L791 248L802 216L829 204L857 214L914 216L978 207L1008 195L1052 219L1100 181V300Z" fill="url(#cv-rock)"/>
  <path d="M730 292L771 268L790 247L809 212L827 207L818 212L799 244L846 216L823 233L794 260L767 274L761 279ZM850 269L883 252L902 244L946 225L969 232L929 236L890 267L871 293L843 297L881 266Z" fill="#905875" opacity=".63"/>
  <path d="M771 280L807 263L835 240L817 267L848 250L824 282L808 295H759ZM921 273L940 248L964 248L993 224L1012 222L1014 241L1071 196L1100 247V300H911Z" fill="#242143"/>
  <path d="M871 219Q927 227 855 240T854 262Q885 278 785 300H853Q925 277 886 258T912 238Q969 228 943 218Z" fill="#906082"/>
  <path d="M869 220Q922 229 853 240Q812 247 851 262Q884 275 791 300M934 220Q963 228 913 237T879 260" stroke="#ffc086" stroke-width="1.6" fill="none"/>
  <path d="M872 225L937 226M881 230L929 231M875 235L913 235M850 241L885 241M838 247H875M840 253H869M854 260H878M866 266H889M863 273H891M851 280H889M835 288H874" stroke="#3d294f" stroke-width="2.5"/>
  <g fill="#20334d">
    ${[[790,234,1.26],[807,231,.96],[825,220,1.34],[1006,219,1.98],[988,226,1.35],[1033,223,2.1]].map(([x,y,h]) => fir(x,y,h)).join('')}
  </g>
  <path d="M775 252L792 222L805 218L813 224L821 213L831 213L847 213L871 232L851 229L838 229L809 244Z" fill="#282146"/>
  <g fill="#171c39">
    ${line(12,i => fir(932+i*16,271-i*4, .77+(i*7%5)/4))}
    <path d="M822 300L943 252L988 230L1036 219L1100 201V300Z"/>
  </g>
  <use href="#cv-beacon" x="853" y="214"/><use href="#cv-beacon" x="958" y="212"/>
  <use href="#cv-beacon" x="864" y="225"/><use href="#cv-beacon" x="906" y="232"/>
  <use href="#cv-beacon" x="825" y="240"/><use href="#cv-beacon" x="906" y="257"/>
  <g fill="#10132b">
    <path d="M0 192L444 226L551 241L613 258L648 276L779 300H0ZM882 300L998 260L1056 221L1100 222V300Z"/>
    ${[[477,282,3.8],[504,283,2.32],[533,287,3.12],[571,292,2.4],[597,311,2.89],[623,282,1.32],[642,309,1.64],[661,302,1.1],[681,311,.96],[710,324,1.43],[755,332,1.62],[967,304,1.39],[992,294,1.4],[1017,302,2.71],[1044,286,2.59],[1087,294,4.87],[1065,288,2.35]].map(([x,y,h]) => fir(x,y,h)).join('')}
  </g>`;

// Pip follows an arc of stardust across the lake.
const pilot = `<g transform="translate(674 81)">
  <path d="M-116 37Q-75 60-10 7" stroke="#ffe8be" opacity=".65" stroke-width="1.4" stroke-dasharray="1 6" stroke-linecap="round" fill="none"/>
  <use href="#cv-star" x="-44" y="31"/>
  <g class="civic-pilot"><g transform="rotate(18)">
    <path d="M-6-10L-9-18M6-10L9-18" fill="none" stroke="#abffea" stroke-width="1.6"/>
    <circle cx="-9" cy="-18" r="2.6" fill="#88edcf"/><circle cx="9" cy="-18" r="2.6" fill="#88edcf"/>
    <path d="M-14 14V0a14 14 0 0 1 28 0v14l-6-4-5 4-6-4-5 4-4-3Z" fill="#fff9e8" stroke="#36285e" stroke-width="1.5" stroke-linejoin="round"/>
    <g fill="#22234b"><ellipse cx="-3.6" cy="-1" rx="1.9" ry="2.9"/><ellipse cx="6" cy="-1" rx="1.9" ry="2.9"/></g>
    <path d="M-2 5Q1 8 5 5" stroke="#241844" stroke-width="1.3" stroke-linecap="round" fill="none"/>
    <path d="M-9 3H-7M9 3H11" stroke="#f5a28a" stroke-width="2" stroke-linecap="round"/>
  </g></g>
</g>`;

let instance = 0;
export function panorama() {
  // Adjacent panels can overlap briefly during navigation. Keep their paint references independent.
  const key = 'cv' + ++instance + '-';
  const picture = (paint + sky + valley + hall + hill + pilot).replaceAll('id="cv-', 'id="' + key).replaceAll('#cv-', '#' + key);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="civic-landscape" viewBox="0 0 1100 300" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">${picture}</svg>`;
}
