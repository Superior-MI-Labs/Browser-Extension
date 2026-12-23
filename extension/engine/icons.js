const shapes = {
    harbor:['....YY..........','...YYYY.........','....YY..........','....LL..........','...LLLL.........','...LWWL.........','...LLLL.........','....LL..........','....LL..........','...LLLL.........','...BDDDB........','...BDDBB........','..BBBBBBB.......','..CCCCCCCCCC....','CCCC.CCCCC.CCC..','..CCCC..CCCC....'],
    ai:['................','......CC........','.....CCCC.......','..C..CCCC..C....','...C.CCCC.C.....','....CCCCCC......','....CCWWCC......','CCCCCCWWCCCCCC..','.CCCCCCCCCCCC...','...CCCCCCCC.....','....CCCCCC......','...C.CCCC.C.....','..C..CCCC..C....','.....CCCC.......','......CC........','................'],
    apps:['................','.BBBB..YYYY.....','.BWWB..YWWY.....','.BBBB..YYYY.....','.BBBB..YYYY.....','................','.GGGG..CCCC.....','.GWWG..CWWC.....','.GGGG..CCCC.....','.GGGG..CCCC.....','................','................','................','................','................','................'],
    connect:['................','.........CCCC...','........C...CC..','.......C.....C..','......C.....C...','.....C....CC....','....C...CC......','...C...C........','..C...C..C......','.C...CC..C......','.C..C...C.......','.C.....C........','..CCCCCC........','................','................','................'],
    shield:['................','.......GG.......','....GGGGGGGG....','..GGGGGGGGGGGG..','..GDDDDDDDDDDG..','..GDGGDDDDDDDG..','..GDDGGDDDGDDG..','..GDDDGDDGGDDG..','...GDDGGGGDDG...','...GDDDGDDDDG...','....GDDDDDDG....','.....GDDDDG.....','......GDDG......','.......GG.......','................','................'],
    settings:['................','......CCCC......','..CC..CCCC..CC..','..CCCCCCCCCCCC..','...CCCCCCCCCC...','CCCCCDDDDDDCCCCC','CCCCDD....DDCCCC','CCCCDD....DDCCCC','CCCCDD....DDCCCC','CCCCCDDDDDDCCCCC','...CCCCCCCCCC...','..CCCCCCCCCCCC..','..CC..CCCC..CC..','......CCCC......','................','................'],
    account:['................','......CCCC......','.....CCCCCC.....','.....CWWWWC.....','.....CCCCCC.....','......CCCC......','................','....CCCCCCCC....','...CCCCCCCCCC...','..CCCCCCCCCCCC..','..CCCCCCCCCCCC..','..CCCCCCCCCCCC..','................','................','................','................'],
    notes:['................','...YYYYYYYYY....','...YWWWWWWWY....','...YDDDDWWWY....','...YWWWWWWWY....','...YDDDDDWWY....','...YWWWWWWWY....','...YDDDDWWWY....','...YWWWWWWWY....','...YDDDDWWWY....','...YWWWWWWWY....','...YYYYYYYYY....','................','................','................','................'],
    files:['................','................','..YYYYY.........','..YWWYYYYYYYY...','..YWWWWWWWWWY...','..YYYYYYYYYYY...','..YWWWWWWWWWY...','..YWWWWWWWWWY...','..YWWWWWWWWWY...','..YWWWWWWWWWY...','..YYYYYYYYYYY...','................','................','................','................','................'],
    help:['................','.....CCCCCC.....','....CC....CC....','..........CC....','.........CC.....','........CC......','.......CC.......','.......CC.......','................','.......CC.......','.......CC.......','................','................','................','................','................'],
    layout:['................','..CCCCCCCCCCCC..','..C....C.....C..','..C....C.....C..','..C....C.....C..','..CCCCCCCCCCCC..','..C....C.....C..','..C....C.....C..','..C....C.....C..','..CCCCCCCCCCCC..','................','................','................','................','................','................']
  };
const palette={C:'#5cd4ef',B:'#3584c4',Y:'#f4c45c',W:'#eff9ff',D:'#213c55',L:'#c5e7f5',G:'#70cf93',R:'#e26c77'};
const urls=new Map();
export function icon(name){
  const glyph=shapes[name]??shapes.apps;
  if(!urls.has(name)){
    const c=document.createElement('canvas');c.width=c.height=16;const ctx=c.getContext('2d');
    glyph.forEach((row,y)=>[...row].forEach((v,x)=>{if(palette[v]){ctx.fillStyle=palette[v];ctx.fillRect(x,y,1,1);}}));
    urls.set(name,c.toDataURL());
  }
  const el=document.createElement('span');el.className='sprite';el.setAttribute('aria-hidden','true');el.style.backgroundImage='url('+urls.get(name)+')';return el;
}
