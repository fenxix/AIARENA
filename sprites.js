// Внешность: 14×17 пикселей + анимированные детали extra()
export const SPRITES = {
  knight: { size: 6, pal: { o:'#1b1730', a:'#c3cce0', b:'#7d88a8', r:'#e0475b', g:'#ffc247', s:'#e8b48c', leg:'#4a5270' },
    body: ['.....rrr......','....rr........','....ooooo.....','...oaaaabo....','...oaaaabo....','...oaoogoo....','...obaaabo....','.gggoooooo....','gaaagaaaabbo..','garagaggaabbo.','garagrggr.bss.','garagrrrr..oo.','.gag.orrro....','..g..obbbo....','.....ab.ab....'],
    extra: (p, t, f) => { p('#f2f6ff', 12, 0, 2, 11); p('#ffc247', 11, 10, 4, 1); for (let i = 0; i < 7; i++) p('#8f2238', -1 - Math.round(Math.sin(t * 5 + i * .6) * i / 4), 8 + i, 3, 1); if (f.mod) p('#ffc247', 4 + t * 9 % 6, -2, 1, 2); } },
  mage: { size: 5, pal: { o:'#1b1730', p:'#6b4fd1', q:'#47339a', g:'#ffc247', s:'#e8b48c', w:'#e9e6ff', leg:'#2a2050' },
    body: ['.......pp.....','......ppq.....','.....pppq.....','....ppppqq....','...ggggggggg..','..ppppppppppp.','....ssssss....','....wswsww....','...pwwwwwwp...','..ppqwwwwqpp..','..spqqwwqqps..','....pqggqp....','...ppqppqpp...','..ppqppppqpp..','..gggggggggg..'],
    extra: (p, t) => { p('#7a4a2a', 13, 3, 1, 13); p('#5ce1e6', 12, 1 + Math.round(Math.sin(t * 3)), 3, 3); p('#fff', 13, 2 + Math.round(Math.sin(t * 3)), 1, 1); } },
  assassin: { size: 5, pal: { o:'#10201c', h:'#2f6b55', d:'#1f4a3c', s:'#e8b48c', e:'#7dff9b', m:'#dfe6f5', leg:'#1f4a3c' },
    body: ['..............','.....hhhh.....','....hhhhhh....','...hhddddhh...','...hdeddedh...','...hddddddh...','....ossssoo...','...hhdhhdhh...','..hh.dddd.hh..','.ss..hmmh..ss.','.....dddd.....','....hhoohh....','....hh..hh....','....dd..dd....'],
    extra: (p, t) => { for (let i = 0; i < 6; i++) p('#b23a5a', 3 - i, 7 + Math.round(Math.sin(t * 9 + i) * i / 3), 1, 2); p('#dfe6f5', 0, 10, 1, 5); p('#dfe6f5', 13, 5, 1, 5); } },
  golem: { size: 8, pal: { o:'#2a2622', a:'#9a9184', b:'#6c645a', c:'#ffc247', m:'#5f8a4a', leg:'#4a443d' },
    body: ['.....oooooo.....','....oaaaaabo....','....oacaacbo....','.mm.oaaaaabo.mm.','mmaaaobbbboaaamm','aaaaaaaaaaaaaabb','aaabaaaccaaabaab','aab.aacccaab.aab','aab.aaaccaab.aab','aab..abaaab..aab','abbb.aaaabb.abbb','abbb.obbbbo.abbb','.....aab.aab....','....aaab.aaab...'],
    extra: (p, t) => { if (Math.sin(t * 4) > 0) { p('#fff1b8', 6, 2, 1, 1); p('#fff1b8', 9, 2, 1, 1); p('#fff1b8', 7, 7, 2, 1); } } }
};
