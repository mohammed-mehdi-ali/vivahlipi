from pathlib import Path
from math import sin, cos, pi
from html import escape

OUT = Path(__file__).resolve().parents[1] / "public" / "assets"
OUT.mkdir(parents=True, exist_ok=True)
THEMES = [
 ("palace-ivory","#f9ead2","#d7aa72","#a66d44","#f4d0a6","#c87967","#7c3941","#a96f5e","#e8bd83"),
 ("burgundy-silk","#e9bb8a","#b47745","#794328","#b76b67","#66273e","#4d1c30","#85404a","#d9a65f"),
 ("garden-rose","#fff0de","#dfb18a","#ad8067","#f7dace","#d08f8d","#a95766","#a87575","#f0c39b"),
 ("emerald-mehfil","#e8dfb5","#b4a16d","#776743","#a6c2a7","#4f8075","#27574c","#527d67","#d9c286"),
 ("midnight-peacock","#e8ca91","#ac8759","#735538","#8996b6","#39476b","#293753","#515677","#d1af78"),
 ("sunlit-mandap","#fff0bd","#e3b46b","#a8753c","#f8d995","#db8953","#aa5434","#bf7950","#e7ae56"),
]
def art(theme):
 name,light,stone,shade,sky,low,accent,hill,gold=theme
 s=[]
 def a(v): s.append(v)
 a(f'''<svg xmlns="http://www.w3.org/2000/svg" width="720" height="520" viewBox="0 0 720 520">
 <defs>
 <linearGradient id="sky" x2=".12" y2="1"><stop stop-color="{sky}"/><stop offset=".64" stop-color="{low}"/><stop offset="1" stop-color="{shade}"/></linearGradient>
 <linearGradient id="stone" x2=".8" y2="1"><stop stop-color="{light}"/><stop offset=".5" stop-color="{stone}"/><stop offset="1" stop-color="{shade}"/></linearGradient>
 <linearGradient id="surround" x2="1" y2="1"><stop stop-color="{light}"/><stop offset="1" stop-color="{stone}"/></linearGradient>
 <linearGradient id="water" x2=".1" y2="1"><stop stop-color="{low}"/><stop offset="1" stop-color="{accent}"/></linearGradient>
 <pattern id="jalis" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M11 0L22 11 11 22 0 11Z" fill="none" stroke="{shade}" stroke-width=".8" opacity=".55"/><circle cx="11" cy="11" r="1.7" fill="{shade}" opacity=".5"/></pattern>
 <pattern id="paper" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2" cy="3" r=".65" fill="{shade}" opacity=".16"/><circle cx="6" cy="6" r=".45" fill="{light}" opacity=".3"/></pattern>
 <path id="arch" d="M58 490V215 Q38 192 69 174 Q58 147 91 135 Q90 109 126 102 Q133 76 167 75 Q184 51 214 55 Q239 28 273 35 Q306 13 360 10 Q414 13 447 35 Q481 28 506 55 Q536 51 553 75 Q587 76 594 102 Q630 109 629 135 Q662 147 651 174 Q682 192 662 215 V490Z"/>
 <clipPath id="clip"><use href="#arch"/></clipPath>
 <g id="flower" fill="{gold}" stroke="{shade}" stroke-width=".7">
 ''')
 for k in range(10): a(f'<ellipse cy="-9" rx="3.5" ry="8" transform="rotate({k*36})"/>')
 a(f'<circle r="3.6" fill="{accent}"/></g>')
 a(f'''<g id="dome" stroke="{shade}" stroke-width="1.2" fill="url(#stone)">
 <path d="M-39 0Q-39 -8 -29 -14Q-31 -32 0 -45Q31 -32 29 -14Q39 -8 39 0Z"/>
 <path d="M-32 -4Q-23 -29 0 -42Q23 -29 32 -4 M-18 -4Q-13 -31 0 -42Q13 -31 18 -4" fill="none" opacity=".65"/>
 <path d="M-43 0H43V5H-43Z M0 -45V-54" /><circle cy="-55" r="2.6" fill="{gold}"/>
 </g>
 <g id="tower" stroke="{shade}" stroke-width="1.2" fill="url(#stone)">
 <path d="M-22 0H22V-9H17V-78H-17V-9H-22Z"/>
 <path d="M-17 -56H17 M-17 -18H17 M-20 -9H20" fill="none"/>
 <path d="M-8 -22V-43Q0 -57 8 -43V-22Z" fill="{accent}"/>
 <use href="#dome" transform="translate(0 -79) scale(.52)"/>
 </g>
 <g id="palace" stroke="{shade}" stroke-width="1.3" fill="url(#stone)">
 <path d="M-147 0H147V12H-147Z M-136 -7V-69H136V-7Z M-74 -7V-105H74V-7Z"/>
 <path d="M-143 -69H143V-62H-143Z M-80 -105H80V-98H-80Z"/>
 <use href="#dome" transform="translate(0 -106) scale(1.25)"/>
 <use href="#dome" transform="translate(-106 -70) scale(.72)"/>
 <use href="#dome" transform="translate(106 -70) scale(.72)"/>
 <use href="#tower" transform="translate(-143 0) scale(.84)"/>
 <use href="#tower" transform="translate(143 0) scale(.84)"/>
 ''')
 for x in [-118,-94,-54,-28,0,28,54,94,118]:
  y=-51 if abs(x)>75 else -81
  w=8 if x else 13
  h=26 if x else 49
  a(f'<path d="M{x-w} {y+h}V{y+8}Q{x-w} {y+1} {x} {y-4}Q{x+w} {y+1} {x+w} {y+8}V{y+h}Z" fill="{accent}" opacity=".86"/><path d="M{x-w+3} {y+h-2}V{y+8}Q{x} {y-1} {x+w-3} {y+8}V{y+h-2}" fill="none" stroke="{gold}" stroke-width="1"/>')
 a(f'''<path d="M-75 -29H75 M-135 -15H135 M-70 -91H70" fill="none" stroke="{light}" stroke-width="2"/>
 <path d="M-14 -7V-30Q0 -49 14 -30V-7Z" fill="{accent}"/>
 </g>
 <g id="tree" fill="{accent}" stroke="{shade}" stroke-width="1">
 <path d="M-3 0Q0 -32 -8 -61L-3 -65Q7 -28 4 0Z" fill="{shade}"/>
 <path d="M-4 -46Q-18 -73 -31 -58Q-25 -79 -8 -72Q-9 -89 2 -93Q13 -83 10 -71Q31 -77 34 -56Q18 -67 6 -51Q9 -69 1 -72Z"/>
 <path d="M-26 -63Q-8 -65 0 -49 M5 -55Q14 -69 29 -62" fill="none" stroke="{gold}"/>
 </g>
 </defs>
 <rect width="720" height="520" fill="url(#surround)"/>
 <rect width="720" height="520" fill="url(#jalis)" opacity=".55"/>
 <rect x="14" y="12" width="692" height="496" rx="3" fill="none" stroke="{shade}" stroke-width="1.5"/>
 <rect x="20" y="18" width="680" height="484" rx="3" fill="none" stroke="{light}" stroke-width="2"/>
 <use href="#arch" fill="{shade}" stroke="{shade}" stroke-width="10"/>
 <g clip-path="url(#clip)">
 <rect x="40" y="5" width="640" height="490" fill="url(#sky)"/>
 <circle cx="444" cy="130" r="47" fill="{light}" opacity=".82"/>
 <circle cx="444" cy="130" r="53" fill="none" stroke="{light}" opacity=".45"/>
 ''')
 # fine sky lines and birds
 for y,x,w in [(72,202,99),(91,92,118),(119,270,77),(152,505,85),(173,90,103),(191,420,122)]:
  a(f'<path d="M{x} {y}q{w/3} -5 {w/2} 0t{w/2} 0" fill="none" stroke="{light}" stroke-width="1.3" opacity=".55"/>')
 for x,y in [(247,119),(262,112),(273,121),(503,183),(518,176)]:
  a(f'<path d="M{x-5} {y}q4 -4 5 0q3 -4 7 -3" fill="none" stroke="{accent}" stroke-width="1.3" opacity=".7"/>')
 a(f'''<path d="M30 281Q90 213 155 252T279 246T405 254T535 234T700 239V490H30Z" fill="{hill}" opacity=".7"/>
 <path d="M20 307Q106 254 192 281T341 278T485 279T600 265T710 277V490H20Z" fill="{shade}" opacity=".52"/>
 <path d="M10 348Q140 320 265 333T500 326T710 329V495H10Z" fill="url(#water)"/>
 <use href="#palace" transform="translate(360 323) scale(1.17)"/>
 <path d="M80 343Q176 332 269 340T450 340T640 338L670 350H51Z" fill="{stone}"/>
 <path d="M220 345L262 339H458L500 345 514 352H207Z" fill="{light}" opacity=".7"/>
 ''')
 for i in range(36):
  y=357+i*3.7; x=85+(i*83)%490; w=20+(i*37)%85
  a(f'<path d="M{x} {y:.1f}q{w/2:.1f} -2 {w} 0" fill="none" stroke="{light}" stroke-width="{.7 if i%2 else 1.1}" opacity="{.28 if i%3 else .5}"/>')
 for x,y,sc in [(94,352,1.05),(120,346,.78),(627,350,1.05),(603,345,.78)]:
  a(f'<use href="#tree" transform="translate({x} {y}) scale({sc})"/>')
 a('</g>')
 a(f'<use href="#arch" fill="none" stroke="{gold}" stroke-width="4"/><use href="#arch" fill="none" stroke="{light}" stroke-width="1.4"/>')
 # symmetrical botanical ornament around the arch
 for flip in [False,True]:
  a('<g transform="translate(720 0) scale(-1 1)">' if flip else '<g>')
  a(f'<path d="M42 459Q17 356 44 260Q47 215 36 195 M43 435Q65 393 48 350 M35 340Q11 300 27 260" stroke="{shade}" stroke-width="2" fill="none"/>')
  for i in range(12):
   y=204+i*22; x=36+7*sin(i*1.7)
   a(f'<path d="M{x:.1f} {y}q-19 -14 -19 -26q19 7 19 26 M{x:.1f} {y+8}q20 -14 22 -24q-20 5 -22 24" fill="{accent}" opacity=".72"/>')
   if i%2==0: a(f'<use href="#flower" transform="translate({x:.1f} {y}) scale(.9)"/>')
  a('<use href="#flower" transform="translate(38 468) scale(1.3)"/>')
  a('</g>')
 for x,y in [(30,29),(690,29),(30,490),(690,490)]:
  a(f'<use href="#flower" transform="translate({x} {y}) scale(.72)"/>')
 a(f'<rect width="720" height="520" fill="url(#paper)" pointer-events="none"/><path d="M58 490H662" stroke="{gold}" stroke-width="3"/></svg>')
 return ''.join(s)
for theme in THEMES:
 (OUT/(theme[0]+'.svg')).write_text(art(theme))

# Distinct compositions for the remaining designs.
def composition(theme):
 name,light,stone,shade,sky,low,accent,hill,gold=theme
 defs=art(theme).split('</defs>')[0]
 s=[defs,'</defs>']
 def a(v): s.append(v)
 a(f'<rect width="720" height="520" fill="{accent}"/><rect width="720" height="520" fill="url(#jalis)" opacity=".8"/>')
 a(f'<rect x="14" y="12" width="692" height="496" rx="3" fill="none" stroke="{gold}" stroke-width="2"/><rect x="21" y="19" width="678" height="482" fill="none" stroke="{light}" opacity=".7"/>')
 if name == 'burgundy-silk':
  a(f'<rect x="31" y="28" width="658" height="464" fill="{accent}"/>')
  for i in range(18):
   x=31+i*38
   a(f'<path d="M{x} 28Q{x+22} 230 {x-9} 492H{x+29}Q{x+47} 240 {x+38} 28Z" fill="{stone}" opacity="{.12 if i%2 else .25}"/>')
  a(f'<g transform="translate(145 113)"><rect x="-7" y="7" width="444" height="280" rx="5" fill="{shade}" opacity=".45"/><rect width="444" height="280" rx="4" fill="url(#stone)" stroke="{gold}" stroke-width="2"/><rect x="8" y="8" width="428" height="264" rx="3" fill="{accent}" stroke="{gold}" stroke-width="1"/><rect x="8" y="8" width="428" height="264" fill="url(#jalis)" opacity=".65"/>')
  a(f'<path d="M8 8L222 159 436 8Z" fill="url(#stone)" stroke="{gold}" stroke-width="2"/><path d="M8 272L159 134 M436 272L285 134" fill="none" stroke="{gold}" stroke-width="2"/>')
  a(f'<circle cx="222" cy="158" r="32" fill="{shade}" opacity=".55"/><circle cx="222" cy="155" r="29" fill="url(#stone)" stroke="{gold}" stroke-width="2"/><circle cx="222" cy="155" r="23" fill="none" stroke="{light}"/><use href="#flower" transform="translate(222 155) scale(1.05)"/></g>')
  for x,y in [(55,51),(665,51),(55,469),(665,469)]:
   a(f'<use href="#flower" transform="translate({x} {y}) scale(1.2)"/>')
 elif name == 'garden-rose':
  a(f'<rect x="30" y="28" width="660" height="464" fill="{light}"/>')
  a(f'<use href="#arch" fill="url(#sky)" stroke="{gold}" stroke-width="5"/>')
  a(f'<g clip-path="url(#clip)"><circle cx="360" cy="150" r="58" fill="{light}" opacity=".8"/><path d="M20 360Q120 270 243 326T460 310T700 320V490H20Z" fill="{hill}"/><path d="M20 410Q160 340 350 391T700 367V490H20Z" fill="{accent}" opacity=".65"/>')
  a(f'<g transform="translate(360 362) scale(.8)"><use href="#palace"/></g></g><use href="#arch" fill="none" stroke="{gold}" stroke-width="4"/>')
  # Layered roses and leaves climbing the arch
  for side in [0,1]:
   a('<g transform="translate(720 0) scale(-1 1)">' if side else '<g>')
   for i in range(15):
    y=75+i*28
    x=120-70*sin((y-60)/440*pi*.85)
    a(f'<path d="M{x:.1f} {y}q-25 -18 -29 -35q27 7 29 35 M{x:.1f} {y}q22 -16 29 -33q-25 7 -29 33" fill="{hill}" opacity=".8"/>')
    a(f'<g transform="translate({x:.1f} {y})"><circle r="14" fill="{low}" stroke="{accent}" stroke-width="1"/><path d="M-10 2Q-8 -11 2 -9Q13 -7 8 4Q2 12 -5 5Q-11 0 -3 -5Q5 -8 6 -1Q5 6 0 3" fill="none" stroke="{accent}" stroke-width="1.5"/><path d="M-10 2Q-8 -8 0 -10" fill="none" stroke="{light}" stroke-width="2"/></g>')
   a('</g>')
 elif name == 'emerald-mehfil':
  a(f'<rect x="32" y="30" width="656" height="460" fill="url(#sky)"/><use href="#arch" fill="{accent}" stroke="{gold}" stroke-width="7"/>')
  a(f'<g clip-path="url(#clip)"><rect x="40" y="10" width="640" height="480" fill="{accent}"/><rect x="40" y="10" width="640" height="480" fill="url(#jalis)" opacity=".6"/><circle cx="360" cy="133" r="38" fill="{gold}"/><circle cx="375" cy="122" r="35" fill="{accent}"/><g transform="translate(360 377) scale(1.14)"><use href="#palace"/></g><path d="M60 392Q360 355 660 392V490H60Z" fill="{hill}"/></g>')
  for x,y in [(110,151),(169,94),(551,94),(610,151)]:
   a(f'<g stroke="{gold}" fill="none"><path d="M{x} {y-60}v45" stroke-width="1.4"/><path d="M{x} {y-15}l10 10 -2 22 -8 8 -8 -8 -2 -22Z" fill="{stone}" stroke-width="2"/><path d="M{x} {y-10}v29 M{x-8} {y-4}h16" stroke="{light}"/></g>')
 elif name == 'midnight-peacock':
  a(f'<rect x="32" y="30" width="656" height="460" fill="{accent}"/><use href="#arch" fill="url(#sky)" stroke="{gold}" stroke-width="5"/>')
  for i in range(65):
   x=65+(i*137)%590; y=35+(i*79)%425
   a(f'<circle cx="{x}" cy="{y}" r="{1 if i%3 else 2}" fill="{light}" opacity=".75"/>')
  a(f'<circle cx="360" cy="208" r="111" fill="{accent}" stroke="{gold}" stroke-width="2"/>')
  # Peacock fan, with repeated feather eyes
  for i in range(15):
   angle=-75+i*10
   a(f'<g transform="translate(360 390) rotate({angle})"><path d="M0 0Q-25 -100 -13 -192Q0 -230 13 -192Q25 -100 0 0Z" fill="{hill}" stroke="{gold}" stroke-width="1.5"/><path d="M0 -7V-189" stroke="{gold}" fill="none"/><ellipse cy="-184" rx="12" ry="20" fill="{stone}" stroke="{light}"/><ellipse cy="-181" rx="8" ry="14" fill="{accent}"/><ellipse cy="-179" rx="4" ry="8" fill="{sky}"/></g>')
  a(f'<path d="M323 416Q303 390 330 368Q347 355 362 364Q374 349 376 328Q380 310 393 311Q407 312 409 324Q397 318 391 330Q389 359 375 376Q381 398 364 414Q344 429 323 416Z" fill="{accent}" stroke="{gold}" stroke-width="2"/><circle cx="398" cy="320" r="2" fill="{light}"/>')
 elif name == 'sunlit-mandap':
  a(f'<use href="#arch" fill="url(#sky)" stroke="{gold}" stroke-width="5"/><g clip-path="url(#clip)"><circle cx="360" cy="146" r="65" fill="{light}" opacity=".65"/><path d="M30 360Q170 295 280 340T520 326T700 333V490H30Z" fill="{hill}"/>')
  a(f'<path d="M174 239L360 128 546 239Z" fill="url(#stone)" stroke="{shade}" stroke-width="3"/><path d="M188 231L360 145 532 231Z" fill="{accent}" opacity=".85"/><path d="M160 238H560V251H160Z" fill="{gold}" stroke="{shade}"/>')
  for x in [188,235,485,532]:
   a(f'<g fill="url(#stone)" stroke="{shade}" stroke-width="1.4"><path d="M{x-13} 413h26v-10h-5V260h5v-12h-26v12h5v143h-5Z"/><path d="M{x-5} 268v124 M{x+5} 268v124" fill="none" stroke="{gold}"/></g>')
  for x in range(176,550,13):
   y=252+19*sin((x-176)/374*pi*4)**2
   a(f'<use href="#flower" transform="translate({x} {y:.1f}) scale(.53)"/>')
  a(f'<path d="M145 414H575V430H145Z M127 430H593V443H127Z" fill="url(#stone)" stroke="{shade}"/><g transform="translate(360 402) scale(.9)"><use href="#flower" transform="translate(-40 0)"/><use href="#flower"/><use href="#flower" transform="translate(40 0)"/></g></g>')
 for x,y in [(34,34),(686,34),(34,486),(686,486)]:
  a(f'<use href="#flower" transform="translate({x} {y}) scale(.8)"/>')
 a('<rect width="720" height="520" fill="url(#paper)" pointer-events="none"/></svg>')
 return ''.join(s)
for theme in THEMES[1:]:
 (OUT/(theme[0]+'.svg')).write_text(composition(theme))
