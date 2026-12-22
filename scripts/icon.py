from PIL import Image, ImageDraw
S=1024; im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
d.rounded_rectangle((32,32,992,992),220,fill=(15,90,99,255))
m=Image.new('L',(S,S),0); q=ImageDraw.Draw(m); q.ellipse((212,212,812,812),fill=255); q.ellipse((372,172,892,692),fill=0)
im.paste((243,247,248,255),(0,0),m)
im=im.resize((512,512),Image.LANCZOS); im.save('src/ui/icon.png'); im.save('build/icon.ico',sizes=[(16,16),(32,32),(48,48),(256,256)])
