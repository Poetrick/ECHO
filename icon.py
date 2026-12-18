from PIL import Image,ImageDraw
a=Image.new("RGBA",(1024,1024))
d=ImageDraw.Draw(a)
d.rounded_rectangle((0,0,1023,1023),240,"#141323")
for i,h in enumerate([206,470,710,370,540,218]):
 x=209+i*121
 d.rounded_rectangle((x-42,512-h//2,x+42,512+h//2),42,("#a596ff","#9684ff","#8977ff","#848aff","#73c1e7","#65e6cf")[i])
a.save("echo.ico",sizes=[(n,n) for n in (16,24,32,48,64,128,256)])
a.resize((128,128)).save("logo.png")
