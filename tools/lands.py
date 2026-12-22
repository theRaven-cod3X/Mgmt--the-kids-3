"""Pip's lands: one small picture for each place, one pixel for each square of the Game of Life, by night, by day and at
Christmas. Needs Pillow. From the repository's root: python3 tools/lands.py, then node scripts/lands.mjs and
node scripts/themes.mjs write the pictures into the stylesheets."""
import random, math, sys
from PIL import Image
W,H,C=288,64,144
def hx(s): s=s.lstrip('#'); return tuple(int(s[i:i+2],16) for i in (0,2,4))
B4=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]]
class Land:
    def __init__(s,name,mode,p):
        s.n,s.m,s.p=name,mode,p; s.im=Image.new('RGB',(W,H)); s.px=s.im.load(); s.r=random.Random(name)
        stops=[hx(c) for c in p['sky']]; k=len(stops)-1; sky_h=p.get('sh',52)
        for y in range(H):
            t=min(max((y-6)/(sky_h-6),0),1)*k; i=min(int(t),k-1); f=t-i
            for x in range(W):
                # ordered dither between neighbouring sky colours, in five steps
                q=f*3; a=int(q); u=(a+(1 if (q-a)*16>B4[y%4][x%4]+.5 else 0))/3
                s.px[x,y]=tuple(round(stops[i][j]+(stops[i+1][j]-stops[i][j])*u) for j in range(3))
    def c(s,k): return hx(s.p[k]) if k in s.p else hx(k)
    def dot(s,x,y,k):
        if 0<=x<W and 0<=y<H: s.px[int(x),int(y)]=s.c(k)
    def rect(s,x,y,w,h,k):
        for j in range(int(h)):
            for i in range(int(w)): s.dot(x+i,y+j,k)
    def disc(s,cx,cy,r,k,k2=None):
        for y in range(int(cy-r),int(cy+r)+1):
            for x in range(int(cx-r),int(cx+r)+1):
                if (x-cx)**2+(y-cy)**2<=r*r+.4: s.dot(x,y,k2 if k2 and (x-cx)+(y-cy)>r*.55 else k)
    def stars(s,n,k='star',top=34):
        for _ in range(n):
            x,y=s.r.randrange(W),s.r.randrange(1,top)
            if abs(x-C)<38 and y<30: continue  # the title's sky stays clear
            s.dot(x,y,k)
    def hill(s,base,amp,k,k2,f1=.031,f2=.083,ph=0,flat=2,tex=.05):
        ys=[]
        for x in range(W):
            xx=(x//flat)*flat; y=base+amp*math.sin(xx*f1+ph)+amp*.45*math.sin(xx*f2+ph*2.1); ys.append(round(y))
        for x in range(W):
            for y in range(ys[x],H):
                d=y-ys[x]; s.dot(x,y,k2 if d==0 else k)
                if d>1 and s.r.random()<tex: s.dot(x,y,k2)
        return ys
    def art(s,x,y,rows,key,flip=False):
        for j,row in enumerate(rows):
            if flip: row=row[::-1]
            for i,ch in enumerate(row):
                if ch in key: s.dot(x+i,y+j,key[ch])
PIP=[".t.......t.","..#.....#..","...#####...","..#######..",".#########.",".##o###o##.",".##o###o##.",".#p#####p#.",".#########.",".#########.",".#########.",".##.###.##.","..#..#..#.."]
HAT=["......ww.","....rrww.","...rrrr..","..rrrrrr.",".wwwwwwww"]
def pip(l,x,y):
    l.art(x,y,PIP,{'#':'pipw','t':'cell','o':'#14173A','p':'#FF9FB0'})
    if l.m=='xmas': l.rect(x+1,y,9,2,'pipw'); l.art(x+1,y-3,HAT,{'r':'#D7263D','w':'#FFFFFF'}); l.pip=(x,y)
def tree(l,x,base,h,k,k2,t='trunk'):
    l.rect(x-1,base-h+5,2,h-5,t); r=h*.36
    l.disc(x,base-h+r,r,k,k2); l.disc(x-r*.8,base-h+r*1.5,r*.7,k,k2); l.disc(x+r*.8,base-h+r*1.4,r*.72,k,k2)
def house(l,x,base,w,h,wall,roof,win='win',door=True):
    l.rect(x,base-h,w,h+4,wall)
    for i in range(w//2+2): l.rect(x-1+i,base-h-1-i//1*1+0,w+2-2*i,1,roof) if w+2-2*i>0 else None
    for wx in range(x+2,x+w-3,5):
        for wy in range(base-h+2,base-3,5): l.rect(wx,wy,2,2,win)
    if door: l.rect(x+w//2-1,base-4,3,4,'door')
def lantern_string(l,y0,sag,step,cols,x0=0,x1=W):
    span=46
    for x in range(x0,x1):
        t=((x%span)/span)*2-1; y=y0+sag*(1-t*t); l.dot(x,y,'wire')
        if x%step==step//2:
            k=cols[(x//step)%len(cols)]; l.rect(x-1,y+1,3,3,k); l.dot(x,y+4,k)
# ---- the places ----
def garden(l):
    l.stars(70); l.disc(C+28,31,5,'moon','moon2')
    l.hill(40,4,'far','far2',ph=.8); y2=l.hill(46,3.2,'mid','mid2',ph=2.4)
    tree(l,C-33,y2[C-33]+2,24,'leaf','leaf2'); tree(l,C+52,y2[C+52]+2,20,'leaf','leaf2'); tree(l,C-74,y2[C-74]+2,17,'leaf','leaf2'); tree(l,C+96,y2[C+96]+2,26,'leaf','leaf2'); tree(l,C-118,y2[C-118]+2,22,'leaf','leaf2')
    # the horse and the rooster of the seed box, out on the hill
    horse=['.....##.','....####','....#..#','#####...','#####...','.#..#...','.#..#...'];rooster=['....#.#.','....###.','#...#.##','##.####.','.#####..','..###...','..#.#...']
    l.art(C+16,y2[C+19]-6,horse,{'#':'pet'}); l.art(C-68,y2[C-64]-6,rooster,{'#':'pet'},True)
    y3=l.hill(54,2.2,'near','near2',ph=5,tex=.02)
    for i,x in enumerate([-37,-27,-14,-6,9,24,33,48,63,-52,-66,-88,-104,82,101,118,-124]):
        x+=C; y=y3[x]; h=5+(i*7)%5; k=['f1','f2','f3'][i%3]
        l.rect(x,y-h,1,h+1,'stem'); l.dot(x-1,y-2,'stem'); l.dot(x+1,y-3,'stem')
        l.rect(x-1,y-h-2,3,3,k); l.dot(x,y-h-3,k); l.dot(x,y-h+1,k); l.dot(x-2,y-h-1,k); l.dot(x+2,y-h-1,k); l.dot(x,y-h-1,'eye')
    pip(l,C-6,y3[C]-13)
def workshop(l):
    l.stars(40,top=26)
    for x in range(0,W,2):
        h=6+int(5*abs(math.sin(x*.12))+4*abs(math.sin(x*.05+1))); l.rect(x,46-h,2,h+8,'far')
    def gear(cx,cy,r,k,k2,hub):
        for a in range(12):
            t=a*math.pi/6; l.disc(cx+math.cos(t)*(r+1.2),cy+math.sin(t)*(r+1.2),1.7,k)
        l.disc(cx,cy,r,k,k2); l.disc(cx,cy,r*.45,hub); l.disc(cx,cy,r*.2,k)
    gear(C-27,42,13,'g1','g1b','far'); gear(C-6,50,7,'g2','g2b','far'); gear(C+78,44,15,'g2','g2b','far'); gear(C-92,46,11,'g2','g2b','far'); gear(C+118,50,8,'g1','g1b','far')
    # a crane lifting three squares in a row: the Blinker
    x=C+30; l.rect(x,20,3,36,'steel')
    for y in range(22,54,4): l.dot(x+1,y,'far')
    l.rect(x-22,18,32,3,'steel'); l.rect(x+6,21,5,5,'g1'); l.rect(x-18,21,1,8,'wire')
    for i in range(3): l.rect(x-24+i*4,29,3,3,'cell')
    l.rect(0,55,W,9,'near'); l.rect(0,55,W,1,'near2')
    for x in range(4,W,14): l.rect(x,59,8,1,'near2')
    for x,h,k in [(C-52,9,'g2'),(C-48,7,'cell'),(C+46,10,'g1'),(C+51,7,'cell'),(C-112,9,'cell'),(C-70,7,'g1')]: l.rect(x,55-h,2,h,k); l.rect(x-1,55-h-2,4,3,'steel')
    pip(l,C+6,42)
def shop(l):
    l.stars(60,top=30)
    for x in range(-6,W,26):
        h=9+(x*7)%9; house(l,x,50,15,h,'far','far2','win',False)
    lantern_string(l,13,4,9,['f1','win','f2','cell'])
    def stall(x,w,top,a,b):
        l.rect(x+2,top+8,w-4,56-top-8,'stallin')
        l.rect(x+2,top+8,2,60-top,'post'); l.rect(x+w-4,top+8,2,60-top,'post')
        for i in range(w):
            k=a if (i//4)%2==0 else b; inset=0
            for j in range(9):
                if i>=(6-j if j<6 else 0) and i<w-(6-j if j<6 else 0): l.dot(x+i,top+j,k)
            if i%4 in(1,2): l.dot(x+i,top+9,k)
        l.rect(x,48,w,3,'wood2'); l.rect(x+1,51,w-2,9,'wood')
        for i in range(x+4,x+w-3,8): l.rect(i,53,1,6,'wood2')
    stall(C-28,56,21,'aw1','aw2'); stall(C-92,42,28,'aw3','aw2'); stall(C+52,42,28,'aw3','aw2'); stall(C-138,34,30,'aw1','aw2'); stall(C+106,34,30,'aw1','aw2')
    for x,y,k in [(C-21,40,'f2'),(C-11,41,'cell'),(C+10,40,'f1'),(C+18,41,'win')]: l.rect(x,y,7,48-y,k); l.rect(x+1,y+1,5,1,'aw2'); l.rect(x+1,y+3,3,1,'aw2')
    pip(l,C-4,36); l.rect(C-28,48,56,3,'wood2')
    l.rect(0,58,W,6,'near'); l.rect(0,58,W,1,'near2')
def books(l):
    l.stars(60,top=28); l.disc(C-86,13,5,'moon','moon2')
    x=0; i=0; ks=['b1','b2','b3','b4','b5','b6']
    r=random.Random(8)
    while x<W:
        w=r.choice([5,6,7,8,9]); h=r.randrange(15,30)
        if abs(x+w/2-C)<10: h=17
        k=ks[(i*5+r.randrange(2))%6]; l.rect(x,57-h,w,h,k); l.rect(x+w-1,57-h,1,h,'edge')
        l.rect(x+1,57-h+3,w-3,1,'gilt'); l.rect(x+1,57-h+5,w-3,1,'gilt'); l.rect(x+1,57-5,w-3,1,'gilt')
        if w>6: l.rect(x+w//2-1,57-h+8,2,min(7,h-15) if h>17 else 1,'gilt')
        x+=w; i+=1
    pip(l,C-5,27); 
    l.rect(C-9,37,8,1,'aw2'); l.rect(C+1,37,8,1,'aw2'); l.rect(C-9,38,18,2,'f1')
    # a reading lamp
    l.rect(C+22,24,1,16,'steel'); l.rect(C+17,23,6,1,'steel'); l.rect(C+13,24,7,3,'win'); l.rect(C+14,27,5,1,'glow')
    l.rect(0,57,W,7,'near'); l.rect(0,57,W,1,'near2')
def music(l):
    l.stars(60,top=26)
    for x in range(0,W,4):
        d=abs(x-C); h=8+int(12*abs(math.sin(x*.19))*abs(math.cos(x*.043))+7*abs(math.sin(x*.071)))
        if d<26: h=max(5,h//2)
        for y in range(h):
            k='q1' if y<h*.45 else 'q2' if y<h*.8 else 'q3'
            l.rect(x,51-y*1,3,1,k if y%2==0 else 'far')
    heart=[".##..##.","########","########","########",".######.","..####..","...##..."]
    for j,row in enumerate(heart):
        for i,ch in enumerate(row):
            if ch=='#': l.rect(C-16+i*4,14+j*4,3,3,'heart' if not(i<3 and j<2) else 'heart2')
    l.rect(0,52,W,12,'near')
    for x in range(0,W,4):
        for y in range(54,63,2):
            if (x*7+y*13)%11<4: l.rect(x,y,3,1,'q1')
    l.rect(0,52,W,1,'near2')
def heroes(l):
    l.stars(150,top=44)
    seven=[(C-35,30),(C-24,23),(C-13,30),(C-2,22),(C+10,28),(C+24,21),(C+35,27)]
    for (a,b),(c,d) in zip(seven,seven[1:]):
        n=max(abs(c-a),abs(d-b))
        for t in range(0,n,2): l.dot(round(a+(c-a)*t/n),round(b+(d-b)*t/n),'link')
    for x,y in seven:
        l.rect(x-1,y-1,3,3,'win')
        for dx,dy in((0,-2),(0,2),(-2,0),(2,0)): l.dot(x+dx,y+dy,'gold')
    l.hill(47,5,'far','far2',ph=1.6); y=l.hill(53,3,'mid','mid2',ph=3.3)
    # the observatory
    b=y[C+18]; l.rect(C+10,b-7,18,10,'stone'); l.disc(C+18.5,b-8,8,'dome','dome2'); l.rect(C+10,b-7,18,9,'stone'); l.rect(C+17,b-16,3,8,'far'); l.rect(C+17,b-19,2,6,'gold'); l.rect(C+13,b-4,3,3,'win'); l.rect(C+22,b-4,3,3,'win')
    y=l.hill(58,1.6,'near','near2',ph=.4,tex=.02); pip(l,C-22,y[C-17]-13)
def nightsky(l):
    l.stars(170,top=44); l.hill(47,5,'far','far2',ph=1.6); l.hill(53,3,'mid','mid2',ph=3.3); l.hill(58,1.6,'near','near2',ph=.4,tex=.02)
def village(l):
    l.stars(60,top=26); l.hill(42,4,'far','far2',ph=2)
    for x,w,h,a,b in [(-140,18,14,'h1','r1'),(-116,14,20,'h2','r2'),(-96,20,12,'h3','r1'),(-70,14,17,'h1','r2'),(-50,16,12,'h2','r1'),(-36,14,17,'h3','r2'),(20,16,13,'h1','r1'),(38,14,19,'h2','r2'),(56,20,12,'h3','r1'),(80,14,18,'h1','r2'),(98,18,13,'h2','r1'),(122,16,18,'h3','r2')]: house(l,C+x,56,w,h,a,b)
    # the clock tower of the opening scene
    l.rect(C-14,24,11,34,'h1'); l.rect(C-15,24,13,1,'r1')
    for i in range(6): l.rect(C-14+i,23-i,11-2*i,1,'r1')
    l.disc(C-9,30,3,'win'); l.rect(C-9,28,1,3,'door'); l.rect(C-9,30,2,1,'door'); l.rect(C-10,38,3,4,'win'); l.rect(C-10,46,3,4,'win')
    lantern_string(l,19,5,8,['f1','win','cell','f2'],C-3,W); lantern_string(l,19,5,8,['f2','win','f1','cell'],0,C-15)
    l.rect(0,57,W,7,'near'); l.rect(0,57,W,1,'near2'); pip(l,C+4,45)
def temple(l):
    l.stars(90,top=32); l.disc(C+33,26,6,'moon','moon2'); l.hill(42,5,'far','far2',ph=2.6); l.hill(49,3,'mid','mid2',ph=.5)
    x0=C-27
    for i in range(3): l.rect(x0-3+i,55-i*2,54-2*i,2,'stone' if i%2 else 'stone2')
    for i in range(6): l.rect(x0+2+i*8,34,4,16,'stone'); l.rect(x0+5+i*8,34,1,16,'stone2'); l.rect(x0+1+i*8,33,6,1,'gold')
    for i in range(5): l.rect(x0+6+i*8,36,4,14,'door')
    l.rect(x0+22,40,4,10,'win'); l.rect(x0-1,30,50,3,'stone'); l.rect(x0-1,30,50,1,'gold')
    for i in range(9): l.rect(x0+1+i*2.6,29-i,46-i*5.2,1,'stone2' if i%3 else 'stone')
    l.disc(x0+24,26,2,'gold')
    for x in(-128,-100,-72,66,92,120): 
        h=13; l.rect(C+x,55-h,3,h,'leaf'); l.rect(C+x-1,55-h+3,5,h-5,'leaf'); l.rect(C+x+1,55-h-2,1,2,'leaf')
    l.rect(0,57,W,7,'near'); l.rect(0,57,W,1,'near2'); pip(l,C+27,45)
def desk(l):
    l.stars(50,top=24); l.hill(44,4,'far','far2',ph=1)
    ks=['b1','b2','b3','b4','b5','b6']
    for i,x in enumerate(range(2,W,12)):
        h=18+int(8*abs(math.sin(i*1.7))); 
        if abs(x+4-C)<14: h=13
        k=ks[(i*5)%6]; y=57-h; l.rect(x,y,8,h,k); l.rect(x+5,y,2,h,'edge'); l.rect(x+1,y-2,6,2,'wood'); l.rect(x+2,y-4,4,2,'wood'); l.rect(x+3,y-6,2,2,k)
    l.rect(0,57,W,7,'near'); l.rect(0,57,W,1,'near2'); l.rect(C-9,35,18,11,'aw2'); l.rect(C-9,35,18,1,'f1'); l.rect(C+4,37,3,3,'f1'); l.rect(C-7,38,8,1,'edge2'); l.rect(C-7,40,6,1,'edge2'); pip(l,C-5,32-9)
def dunes(l):
    l.stars(120,top=34); l.disc(C+27,28,5,'moon','moon2')
    l.hill(42,5,'far','far2',ph=.3); l.hill(49,3.5,'mid','mid2',ph=2.9)
    y=l.hill(55,2.2,'near','near2',ph=4.4,tex=.03)
    for cx,r in((C-26,9),(C-44,6),(C+70,10),(C+90,6),(C-90,8)):
        l.disc(cx,54,r,'dome','dome2'); l.rect(cx-1,54-r,1,r,'stone2'); l.rect(cx-4,48,2,2,'win'); l.rect(cx+2,48,2,2,'win')
    for x in range(W): l.rect(x,y[x],1,H-y[x],'near'); l.dot(x,y[x],'near2')
    ship=["...#...","..###..","..#o#..","..###..","..###..",".#####.","#.###.#","#..r..#"]
    l.art(C+18,y[C+20]-14,[r for s in ship for r in (s,)*1],{'#':'pipw','o':'cell','r':'f1'}); l.rect(C+18,y[C+20]-6,7,6,'steel'); pip(l,C-6,y[C]-13)
DUKAT=["......r.b.r......",".....rrbbbrr.....",".....rrrbrrr.....","..r...rrrrr...r..",".rbr...rrr...rbr.","..g..g..g..g..g..","..gg.gg.g.gg.gg..","...ggg..g..ggg...",".....gg.g.gg.....","......ggggg......","....rr..g..rr....","...rrrr.g.rrrr...","...rrrrrrrrrrr...","....rrrrrrrrr....",".....rrrrrrr.....","......rrrrr......",".......rrr.......","........r........"]
def cellar(l,x,base,w,h):
    # a Slovácko wine cellar: whitewash, a painted cobalt foot, a round door with a red ornament
    l.rect(x,base-h,w,h,'wash'); l.rect(x,base-3,w,3,'blue')
    for i in range(w//2+1): l.rect(x-1+i,base-h-1-i,w+2-2*i,1,'roof')
    c=x+w//2; l.rect(c-2,base-7,5,7,'door'); l.rect(c-1,base-8,3,1,'door')
    for dx,dy in((-3,-8),(-2,-9),(0,-10),(2,-9),(3,-8)): l.dot(c+dx,base+dy,'red')
    l.dot(c,base-h-2,'win'); l.dot(c,base-h-3,'win')
def mint(l):
    l.stars(80,top=30)
    l.hill(40,5,'far','far2',ph=1.1)
    # the dukat comes up behind the vineyards
    cx,cy,r=C+2,29,17
    l.disc(cx,cy,r,'rim','rim2'); l.disc(cx,cy,r-1,'rim'); l.disc(cx,cy,r-3,'coin')
    for a in range(24):
        t=a*math.pi/12; l.dot(round(cx+math.cos(t)*(r-1.4)),round(cy+math.sin(t)*(r-1.4)),'bead')
    l.art(cx-8,cy-10,DUKAT,{'r':'red','b':'blue','g':'green'})
    y2=l.hill(48,3.2,'mid','mid2',ph=3.0,tex=0)
    for x in range(0,W,5):           # rows of vines
        for y in range(y2[x]+2,60,3): l.dot(x+(y//3)%2*2,y,'vine'); l.dot(x+1+(y//3)%2*2,y,'vine')
    for x,w,h in((-39,14,10),(24,15,11),(-62,13,9),(-88,15,11),(52,13,9),(74,15,12),(98,13,9),(-114,14,10),(120,15,11),(-140,15,9)): cellar(l,C+x,57,w,h)
    for x,n in((-20,3),(-15,5),(14,4),(19,2),(43,3),(-46,2)):   # stacks counted twice
        for i in range(n): l.rect(C+x,55-i*2,5,2,'rim' if i%2 else 'rim2'); l.rect(C+x,55-i*2,5,1,'bead')
    l.rect(0,57,W,7,'near'); l.rect(0,57,W,1,'near2')
    for x in range(2,W,9): l.rect(x,60,4,1,'near2')
    pip(l,C-6,45)
COMMON=dict(aw1='#FF6B6B',aw2='#FFF1DC',wood='#7B3E4B',wood2='#D08A5B',pipw='#F6F3FF',star='#FFE9B0',eye='#FFF3C8',cell='#7FE9D8',win='#FFD982',f1='#FF7D6B',f2='#C79BFF',f3='#FFD166',wire='#A9A3C9',door='#1A1230',gold='#F2B94B',gilt='#F0C777',edge='#0E0B26',edge2='#8A7FA8',steel='#8FA4C4',trunk='#3A2A33',moon='#FFE8B8',moon2='#F2C98A',glow='#FFEFC2')
N={'garden':(garden,dict(sky=['#0A2230','#0C3340','#12564F','#2F8264'],far='#175A50',far2='#227063',mid='#124A3E',mid2='#2C8A5E',near='#0B2F2C',near2='#4DBB74',leaf='#1F7A55',leaf2='#155A44',stem='#58C47C',pet='#8CF0B4')),
'workshop':(workshop,dict(sky=['#0A1A33','#0D2A4A','#125069','#1E7F8C'],far='#0E3A55',near='#0A1C34',near2='#2C7D94',g1='#FF9A4D',g1b='#D86F2C',g2='#3FC1CF',g2b='#2490A3',cell='#FFE27A',f1='#FF9A4D')),
'shop':(shop,dict(sky=['#251036','#43174F','#7A2560','#C24A66'],far='#4A1B54',far2='#5E2562',near='#1F0E30',near2='#8C3565',stallin='#2B1138',post='#D9A56A',aw1='#FF6B6B',aw2='#FFF1DC',aw3='#4FB8A8',wood='#7B3E4B',wood2='#D08A5B')),
'books':(books,dict(sky=['#14123A','#241C5C','#43318A','#7A5AAE'],near='#120F33',near2='#5B47A0',b1='#D9574F',b2='#2F6FB3',b3='#E3A83B',b4='#2E8F79',b5='#7E4FB5',b6='#C76A93')),
'music':(music,dict(sky=['#1C0C2C','#3A1145','#73195A','#C03A62'],far='#4B1650',near='#1A0B29',near2='#E2577A',q1='#7E2B77',q2='#D9487D',q3='#FFC36B',heart='#FF5F7E',heart2='#FFA5B0')),
'heroes':(heroes,dict(sky=['#0A1130','#0F1C49','#1B3570','#3F62A0'],far='#16295A',far2='#24407C',mid='#10204A',mid2='#2C4C8A',near='#0B1433',near2='#3A5FA3',stone='#7F94C4',dome='#C9D6F2',dome2='#94A8D6',link='#8FA9DE')),
'village':(village,dict(sky=['#20143F','#432058','#8C3C63','#E58560'],far='#5A2A60',far2='#7A3A6A',near='#1B1136',near2='#A65570',h1='#6B3A78',h2='#833F6E',h3='#4F3277',r1='#D9644F',r2='#3C2660')),
'temple':(temple,dict(sky=['#0B1330','#16224C','#33406E','#8C7A72'],far='#232E57',far2='#33406B',mid='#182247',mid2='#4A4A66',near='#0C1230',near2='#C79A4B',stone='#EBD7A8',stone2='#B99A66',leaf='#1F4A4C')),
'ideas':(desk,dict(sky=['#1A1540','#33205F','#6B3A86','#C26A9A'],far='#45286E',far2='#5C3585',near='#17112F',near2='#7F55B8',b1='#FF7D6B',b2='#4FA8E8',b3='#FFC857',b4='#4CC79A',b5='#A77BE8',b6='#FF9FC0',wood='#F0CFA0')),
'mint':(mint,dict(sky=['#1A0F0B','#3A1E10','#7A4316','#D08A32'],far='#5A3216',far2='#7A4720',mid='#3D2712',mid2='#8A6A2C',vine='#7C9440',near='#1C110B',near2='#C78B3A',wash='#F3E3C8',blue='#2F6FC0',roof='#A8482E',red='#D6213C',green='#2F8F5B',rim='#E3A434',rim2='#A96A1A',bead='#FFE7A3',coin='#FFF6E2',door='#2A1509')),
'mars':(dunes,dict(sky=['#1E1038','#3F1848','#8A2F4C','#E8703F'],far='#6E2744',far2='#8F354A',mid='#5A1F3A',mid2='#C04E40',near='#2A0F2A',near2='#E0693F',dome='#BFE6EA',dome2='#6FB3C6',stone2='#4E8EA6'))}
N['nightsky']=(nightsky,N['heroes'][1])
DAY=dict(aw2='#FFFFFF',star='#FFFFFF',wire='#8A6A78',door='#5A3348',moon='#FFF6DC',moon2='#FFD98F',edge='#6A4A3A',trunk='#7A5240',eye='#FFFFFF',steel='#6E86A6',win='#FFF0B8',pipw='#FFFFFF')
D={'garden':dict(sky=['#CDEBE3','#DDF0DC','#F3F0CF','#FFE3AE'],far='#A9D7B0',far2='#C3E6BE',mid='#7CC08A',mid2='#A5DB9C',near='#EAF3DC',near2='#5FAF6E',leaf='#4FA06B',leaf2='#377F58',stem='#3F8F58',pet='#2F7F5C'),
'workshop':dict(sky=['#CFE6EE','#DDEDEC','#F4EBD2','#FFDDAE'],far='#9CC9D3',near='#E9F1EE',near2='#3F8A9A',g1='#F08A3E',g1b='#C9642A',g2='#3FA7B8',g2b='#287F90',cell='#D9502E',f1='#F08A3E'),
'shop':dict(sky=['#FFDCD6','#FFE3CF','#FFEBCB','#FFD39E'],far='#F2B3A6',far2='#D98B86',near='#FFF3E4',near2='#C9606A',stallin='#8A4456',post='#A86A4A',aw1='#E5505A',aw2='#FFFFFF',aw3='#3E9E90',wood='#C98055',wood2='#8C4C3C'),
'books':dict(sky=['#E4DCF4','#EFE3EE','#FBEAD6','#FFDDAE'],near='#F7F0E4',near2='#7A5FA8'),
'music':dict(sky=['#FFD9DE','#FFE0D3','#FFE9C9','#FFCF9A'],far='#F4B8B4',near='#FFF1E8',near2='#C23A5E',q1='#F0A08F',q2='#DE5F78',q3='#A83A6C',heart='#DB2F57',heart2='#FF8C9C'),
'heroes':dict(sky=['#CBDDF4','#DDE6F1','#F3ECD9','#FFE0B0'],far='#A8C0E2',far2='#C4D5EE',mid='#84A3D2',mid2='#A9C1E4',near='#EEF1F6',near2='#4F74B0',stone='#F4EBD8',dome='#3F66A8',dome2='#2E4F8A',link='#5877B0',win='#E08A1E',gold='#C46A10'),
'village':dict(sky=['#FFDCC8','#FFE4C6','#FFEBC4','#FFCB8E'],far='#EDB38E',far2='#F6C9A4',near='#FFF2E0',near2='#B5574A',h1='#FFF1DA',h2='#FBDCC0',h3='#F3C6B0',r1='#C9503F',r2='#8A4A72',win='#5F86A8'),
'temple':dict(sky=['#DCE3F1','#ECE8E4','#FBEBCF','#FFD79A'],far='#BFC5DA',far2='#D3D6E4',mid='#C9BFA6',mid2='#E3D6B4',near='#FAF3E3',near2='#A67A2E',stone='#FFFBEF',stone2='#D8BE8C',leaf='#5F8F78',win='#7A5A86'),
'ideas':dict(sky=['#F1DDF0','#F9E2E2','#FFEBCF','#FFDAA6'],far='#DDB4D8',far2='#EBC9E2',near='#FBF1EE',near2='#8A55A0',wood='#FFE6C2'),
'mint':dict(sky=['#F9E6C2','#FBEBCB','#FDE9BE','#F8C97A'],far='#E8C588',far2='#F1D6A2',mid='#BFC07A',mid2='#D9D69A',vine='#6E8A3A',near='#FFF6E4',near2='#B9792A',wash='#FFFDF6',blue='#2F6FC0',roof='#C25A3A',red='#C8102E',green='#2F8F5B',rim='#D99A28',rim2='#A96A1A',bead='#FFF0BE',coin='#FFFDF4',door='#5A3320'),
'mars':dict(sky=['#FFD8C2','#FFE0C0','#FFE6BA','#FFC07A'],far='#F0A078',far2='#F8BC92',mid='#E08058',mid2='#F2A274',near='#FFF0DE',near2='#C24E2E',dome='#FFFFFF',dome2='#BFDCE4',stone2='#6A9CB0')}
D['nightsky']=D['heroes']
XMAS=dict(far2='#CFE4DE',mid2='#DDEEEA',near='#0E2A1D',near2='#F4F9FF',leaf='#1F6B4A',leaf2='#154D36',moon='#F6F3E4',moon2='#D8E3DA')
def snow(l,sky):
    """A cap of snow on everything solid that stands against the sky, and flakes in the air."""
    px,pp=l.im.load(),getattr(l,'pip',(-99,0)); solid=lambda x,y: y<H and px[x,y]!=sky[x,y]
    caps=[]
    for x in range(W):
        if pp[0]-1<=x<=pp[0]+11: continue
        y=next((y for y in range(8,54) if all(solid(x,y+k) for k in range(7))),None)
        if y is not None: caps.append((x,y))
    for x,y in caps: l.dot(x,y,'#F4F9FF')
    r=random.Random('snow'+l.n)
    for _ in range(90):
        x,y=r.randrange(W),r.randrange(1,50)
        if px[x,y]==sky[x,y]: l.dot(x,y,'#FFFFFF')
if __name__=='__main__':
    out=sys.argv[1] if len(sys.argv)>1 else 'brand/lands'
    for n,(f,p) in N.items():
        for m in ('night','day','xmas'):
            q={**COMMON,**p}
            if m=='day': q.update(DAY); q.update(D[n])
            if m=='xmas': q.update(XMAS); q['sky']=['#0C2419','#123A2A',p['sky'][2],p['sky'][3]]
            l=Land(n,m,q); sky=l.im.copy().load(); f(l)
            if m=='xmas': snow(l,sky)
            l.im.quantize(64,dither=0).save(f'{out}/{n}-{m}.png',optimize=True)
