from PIL import Image,ImageDraw
from pathlib import Path
import io,struct,math
def num(n):return n.to_bytes(max(1,(n.bit_length()+7)//8),'big')
def tag(k,v):
 if isinstance(v,int):v=num(v)
 n=len(v)
 length=next(i for i in range(1,9) if n<(1<<(7*i))-1)
 return bytes.fromhex(k)+(n|(1<<(7*length))).to_bytes(length,'big')+v
header=tag('1a45dfa3',tag('4286',1)+tag('42f7',1)+tag('42f2',4)+tag('42f3',8)+tag('4282',b'webm')+tag('4287',2)+tag('4285',2))
info=tag('1549a966',tag('2ad7b1',1000000)+tag('4489',struct.pack('>d',4000))+tag('4d80',b'ShadowTools')+tag('5741',b'ShadowTools'))
tracks=tag('1654ae6b',tag('ae',tag('d7',1)+tag('73c5',1)+tag('83',1)+tag('86',b'V_VP8')+tag('e0',tag('b0',320)+tag('ba',180))))
blocks=tag('e7',0)
for i in range(48):
 im=Image.new('RGB',(320,180),'#234570')
 draw=ImageDraw.Draw(im)
 x=85+i*3;y=105-int(55*math.sin(i*math.pi/48))
 draw.ellipse((x-25,y-25,x+25,y+25),fill='#ffbd57')
 for j,c in enumerate(['#435a82','#226473','#123344']):
  draw.polygon([(0,180)]+[(k,105+j*22+int(20*math.sin((k+i*(j+1))/46+j))) for k in range(321)]+[(320,180)],fill=c)
 buf=io.BytesIO();im.save(buf,'WEBP',quality=80)
 raw=buf.getvalue();assert raw[12:16]==b'VP8 '
 blocks+=tag('a3',struct.pack('>BHB',129,round(i*1000/12),128)+raw[20:20+int.from_bytes(raw[16:20],'little')])
Path('src/main/resources/sunrise.webm').write_bytes(header+tag('18538067',info+tracks+tag('1f43b675',blocks)))
