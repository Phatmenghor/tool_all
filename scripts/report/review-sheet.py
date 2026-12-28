import sys
from PIL import Image, ImageDraw
slugs="scientific-calculator percentage-calculator loan-emi-calculator mortgage-calculator compound-interest-calculator discount-calculator sales-tax-vat-calculator tip-bill-split-calculator age-calculator bmi-calculator".split()
out=sys.argv[1]
for v in sys.argv[2:]:
    ims=[Image.open(f"backups/ui-evidence/previews/{v}/{s}-result.jpg").convert("RGB") for s in slugs]
    k=0.55 if v.startswith("tablet") else 1.0
    ims=[i.resize((int(i.width*k),int(i.height*k))) for i in ims]
    w=max(i.width for i in ims); h=max(i.height for i in ims)
    sheet=Image.new("RGB",(w*5+40,h*2+10),(255,0,255))
    for n,i in enumerate(ims): sheet.paste(i,((n%5)*(w+10),(n//5)*(h+10)))
    sheet.save(f"{out}/{v}.jpg",quality=85); print(v,sheet.size)
