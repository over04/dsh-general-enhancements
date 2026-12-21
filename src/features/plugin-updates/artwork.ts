import type {createElement} from 'react'

/** A sealed package with a check mark, drawn locally in both color schemes. */
export function upToDate(h:typeof createElement) {
  return h('svg',{viewBox:'0 0 128 88',width:128,height:88,fill:'none','aria-hidden':true},
    h('defs',null,
      h('linearGradient',{id:'dge-box-top',x2:1,y2:1},
        h('stop',{stopColor:'#BDD6FF'}),h('stop',{offset:1,stopColor:'#85B2FF'})),
      h('linearGradient',{id:'dge-box-front',x2:0.35,y2:1},
        h('stop',{stopColor:'#7FABFF'}),h('stop',{offset:1,stopColor:'#4277E8'})),
      h('linearGradient',{id:'dge-box-side',x2:0.2,y2:1},
        h('stop',{stopColor:'#5589F4'}),h('stop',{offset:1,stopColor:'#2854C6'}))),
    h('circle',{cx:62,cy:43,r:41,fill:'#629BFF',opacity:.085}),
    h('ellipse',{cx:64,cy:77,rx:35,ry:4,fill:'#3166CF',opacity:.1}),
    h('path',{d:'M60 11q2-1 4 0l25 13-27 15-27-15z',fill:'url(#dge-box-top)'}),
    h('path',{d:'M35 24l27 14v36L38 61q-3-1.5-3-5z',fill:'url(#dge-box-front)'}),
    h('path',{d:'M89 24 62 38v36l24-13q3-1.5 3-5z',fill:'url(#dge-box-side)'}),
    h('path',{d:'M72 15 45 29v13l4-1 5 5V34l27-14z',fill:'#EDF5FF',opacity:.9}),
    h('path',{d:'m41 54 10 5',stroke:'#D9EAFF',strokeWidth:2.5,strokeLinecap:'round'}),
    h('circle',{cx:86,cy:61,r:15.5,fill:'#10AF7A',stroke:'var(--dsw-alias-bg-layer-2)',strokeWidth:3}),
    h('path',{d:'m79.5 61 4.5 4.5 8.5-9',stroke:'white',strokeWidth:3,strokeLinecap:'round',strokeLinejoin:'round'}),
    h('path',{d:'M25 24q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6M98 8q0 8 8 8-8 0-8 8 0-8-8-8 8 0 8-8',fill:'#80A8F6'}),
    h('circle',{cx:106,cy:40,r:2.5,fill:'#55CDAE'}),
    h('circle',{cx:23,cy:60,r:2,fill:'#91B6FF'}))
}
