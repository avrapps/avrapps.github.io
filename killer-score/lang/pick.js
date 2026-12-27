// Picks the language from the phone's or browser's settings; English when there is no match.
var KSL = text => { KSL.own = KSL.lines(text); };
KSL.lines = t => t.trim().split('\n');
KSL.codes = 'af am ar az be bg bn ca cs da de el es et eu fa fi fil fr gl gu he hi hr hu hy id is it ja ka kk km kn ko ky lo lt lv mk ml mn mr ms my ne nl no pa pl pt-br pt-pt rm ro ru si sk sl sq sr sv sw ta te th tr uk ur vi zh-cn zh-tw zu'.split(' ');
KSL.pick = wanted => {
  for (const w of wanted) {
    const p = String(w).toLowerCase().replace('_', '-').split('-'), a = { iw: 'he', in: 'id', nb: 'no', nn: 'no', tl: 'fil' }[p[0]] || p[0];
    const c = a === 'zh' ? (p.some(x => ['hant', 'tw', 'hk', 'mo'].includes(x)) ? 'zh-tw' : 'zh-cn') : a === 'pt' ? (p.length > 1 && !p.includes('br') ? 'pt-pt' : 'pt-br') : a;
    if (c === 'en' || KSL.codes.includes(c)) return c;
  }
  return 'en';
};
KSL.code = KSL.pick(navigator.languages?.length ? navigator.languages : [navigator.language]);
document.documentElement.lang = KSL.code;
document.documentElement.dir = ['ar', 'fa', 'he', 'ur'].includes(KSL.code) ? 'rtl' : 'ltr';
document.write('<script src="lang/en.js"><\/script>' + (KSL.code === 'en' ? '' : '<script src="lang/' + KSL.code + '.js"><\/script>'));
