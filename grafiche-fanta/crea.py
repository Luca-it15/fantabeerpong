from PIL import Image,ImageDraw,ImageFont
import zipfile,math
N='#0c2631';T='#51e2d4';W='#f1faff';Y='#ffcf56';R='#ff8875';G='#086f71'
S=2
def font(s,b):return ImageFont.truetype('C:/Windows/Fonts/'+['arial','arialbd','impact'][b]+'.ttf',s*S)
def txt(x,y,t,s,c,b=1,a='lt',m=950):
 f=font(s,b)
 while f.getlength(t)>m*S:s-=1;f=font(s,b)
 d.text((x*S,y*S),t,font=f,fill=c,anchor=a)
def rect(x,y,w,h,c,r=0):d.rounded_rectangle((x*S,y*S,(x+w)*S,(y+h)*S),r*S,c)
def oval(x,y,w,h,c):d.ellipse(((x-w)*S,(y-h)*S,(x+w)*S,(y+h)*S),c)
def poly(p,c):d.polygon([(x*S,y*S) for x,y in p],c)
def cup(x,y,k,c):
 def e(a,b,h):oval(x,y+a*k,b*k,22*k*b/100,h)
 poly([(x-100*k,y),(x+100*k,y),(x+68*k,y+186*k),(x-68*k,y+186*k)],c)
 e(186,68,c)
 poly([(x+48*k,y),(x+100*k,y),(x+68*k,y+186*k),(x+27*k,y+197*k)],'#10293235')
 for a in [49,62,151]:e(a,98-a*.16,'#ffffff60');e(a-4,98-a*.16,c)
 e(4,105,N);e(0,105,'white');e(0,91,N);e(4,79,'#ffffff30')
def star(x,y,r):
 poly([(x+r*(1 if i%2==0 else .44)*math.sin(i*math.pi/5),y-r*(1 if i%2==0 else .44)*math.cos(i*math.pi/5)) for i in range(10)],N)
def row(y,n,t,c):
 rect(64,y,952,96,N if light else '#183945',18)
 txt(145,y+48,n,54,c,2,'mm',141);txt(245,y+48,t,38,W,1,'lm',747)
def lines(y,*l):
 for j,t in enumerate(l):txt(65,y+j*56,t,43,fg,0)
pages=['COME SI GIOCA','FORMAZIONE','PUNTEGGIO','BONUS E MALUS','CAPITANO','CLASSIFICA']
sheet=Image.new('RGB',(840,700),W)
z=zipfile.ZipFile('Fanta-Beer-Pong.zip','w')
for i,name in enumerate(pages):
 light=i in [1,3,5];bg=W if light else N;fg=N if light else W;ac=G if light else T
 im=Image.new('RGB',(2160,2700),bg);d=ImageDraw.Draw(im,'RGBA')
 for j in range(3):poly([(785+j*90,0),(852+j*90,0),(1080,415-j*122),(1080,536-j*122)],'#159a9c19')
 rect(64,62,48,35,ac,6);oval(88,65,11,11,bg)
 txt(133,63,'FANTA BEER PONG',36,fg,2);txt(1015,66,name,29,ac,1,'rt')
 rect(64,123,952,3,fg)
 def title(a,b):
  txt(60,172,a,149,fg,2,m=956);txt(60,338,b,149,ac,2,m=956)
 if i==0:
  title('SU CHI','PUNTI?')
  for j in range(5):cup(168+j*185,642+abs(j-2)*47,.91,T if j!=2 else Y)
  star(538,735,48)
  for j in range(20):
   u=j/20;oval(988-440*u,281+308*u*u,5,5,W)
  oval(555,567,42,42,W)
  lines(1012,'Scegli 5 squadre del torneo.','Ogni loro vittoria ti porta punti.','Chi ne somma di più vince il Fanta.')
 elif i==1:
  title('CREA LA TUA','FORMAZIONE')
  for j,(a,b) in enumerate([('Apri «Squadra Fanta»','Cerca per squadra o giocatore e scegli 5 squadre.'),('Nomina il capitano','Seleziona una delle cinque e tocca «Continua».'),('Conferma le scelte','Controlla la formazione e tocca «Salva squadra».')]):
   y=547+j*176;oval(110,y+38,45,45,N);txt(110,y+38,str(j+1),52,T,2,'mm');txt(184,y,a,50,N);txt(184,y+68,b,37,N,0,m=832)
  rect(64,1080,952,96,T,16);txt(540,1128,'Puoi fare modifiche finché il mercato è aperto.',38,N,1,'mm',903)
 elif i==2:
  title('QUANTO VALE','UNA VITTORIA?')
  row(551,'+10','Per ogni partita vinta',T);row(665,'+50','Per ogni tua squadra in finale',Y)
  lines(839,'Esempio: una delle tue squadre vince','3 partite e raggiunge la finale.')
  txt(64,1010,'30 + 50 = 80 PUNTI',108,Y,2)
  txt(65,1150,'Prima di eventuali altri bonus e del raddoppio.',34,W,0)
 elif i==3:
  title('BONUS','E MALUS')
  for j,(n,t) in enumerate([('+20','Primo posto nelle qualificazioni'),('−20','Ultimo posto nelle qualificazioni'),('+30','Girone a punteggio pieno'),('+25','Accesso al tabellone principale'),('−10','Eliminazione senza vittorie')]):row(526+j*108,n,t,T if n[0]=='+' else R)
  lines(1100,'Chi arriva a pari merito al primo o all’ultimo','posto riceve gli stessi punti.')
 elif i==4:
  title('IL CAPITANO','RADDOPPIA')
  txt(64,535,'×2',194,Y,2);txt(343,561,'Vale per le vittorie a eliminazione',40,W,1,m=666);txt(343,617,'diretta e per il bonus finalista.',40,W,1,m=666)
  row(777,'+20','Vittoria a eliminazione diretta',Y);row(888,'+100','Bonus per aver raggiunto la finale',Y)
  lines(1064,'Nei gironi la vittoria resta da 10 punti.','Gli altri bonus e malus restano fissi.')
 else:
  title('CHI VINCE','IL FANTA?')
  lines(536,'La classifica Fanta somma i punti delle','tue 5 squadre. Ecco un esempio.')
  for j,(a,n) in enumerate([('Capitano',120),('Squadra B',65),('Squadra C',40),('Squadra D',25),('Squadra E',10)]):
   y=712+j*69;txt(65,y,a,34,N);rect(300,y,552,37,'#d7e9ef',7);rect(300,y,n*4.6,37,G if j else '#ffb52e',7);txt(1015,y,str(n),38,N,1,'rt')
  rect(64,1070,952,115,N,18);txt(97,1106,'TOTALE FANTA',49,W,2);txt(980,1096,'260 PUNTI',64,T,2,'rt')
 rect(64,1231,952,3,fg)
 for j in range(6):rect(64+j*63,1276,53,10,ac if i==j else '#90a9ac',5)
 txt(1015,1264,'0%d   /   06'%(i+1),32,fg,1,'rt')
 im=im.resize((1080,1350),1);p='grafiche-fanta/0%d.png'%(i+1);im.save(p);z.write(p,p.split('/')[-1]);sheet.paste(im.resize((280,350),1),(280*(i%3),350*(i//3)))
sheet.save('anteprima-fanta.png');z.close()
