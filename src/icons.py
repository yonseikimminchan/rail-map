"""앱 아이콘 만들기: python3 src/icons.py (cairocffi 필요)"""
import cairocffi as C,math,os
O=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'icons'); os.makedirs(O,exist_ok=True)
def rgb(h): return tuple(int(h[i:i+2],16)/255 for i in(1,3,5))
def draw(n,name,scale=1,radius=0):
    s=C.ImageSurface(C.FORMAT_ARGB32,n,n); g=C.Context(s); g.scale(n/512,n/512)
    if radius:
        r=radius; g.new_sub_path()
        for x,y,a in((512-r,r,-90),(512-r,512-r,0),(r,512-r,90),(r,r,180)): g.arc(x,y,r,math.radians(a),math.radians(a+90))
        g.close_path(); g.clip()
    p=C.LinearGradient(0,0,0,512); p.add_color_stop_rgb(0,*rgb('#1450a3')); p.add_color_stop_rgb(1,*rgb('#0a2c5e')); g.set_source(p); g.paint()
    g.translate(256,256); g.scale(scale,scale); g.translate(-256,-256); g.set_line_join(C.LINE_JOIN_ROUND)
    def line(pts,c,w=46,dash=None):
        g.set_source_rgb(*rgb(c)); g.set_line_width(w); g.set_line_cap(C.LINE_CAP_BUTT if dash else C.LINE_CAP_ROUND); g.set_dash(dash or [])
        g.move_to(*pts[0]); [g.line_to(*q) for q in pts[1:]]; g.stroke()
    # 계획 노선(회색 점선), 운행 노선 셋, 환승역
    line([(-60,392),(118,392),(300,574)],'#8fa3bd',30,[44,30])
    line([(-60,166),(150,166),(256,272),(256,572)],'#2fc46e')
    line([(572,346),(362,346),(256,240),(256,-60)],'#ffb52e')
    line([(-60,574),(256,256),(572,-62)],'#ffffff',46)
    g.set_dash([]); g.set_line_cap(C.LINE_CAP_ROUND)
    for w,c in((124,'#0a2c5e'),(92,'#ffffff')): g.set_source_rgb(*rgb(c)); g.set_line_width(w); g.move_to(238,238); g.line_to(274,274); g.stroke()
    for x,y,c in((116,166,'#2fc46e'),(396,346,'#ffb52e')):
        g.arc(x,y,34,0,7); g.set_source_rgb(1,1,1); g.fill(); g.arc(x,y,19,0,7); g.set_source_rgb(*rgb(c)); g.fill()
    s.write_to_png(os.path.join(O,name))
draw(192,'192.png',1,42); draw(512,'512.png',1,112); draw(512,'mask.png',.8); draw(180,'180.png',.94)
