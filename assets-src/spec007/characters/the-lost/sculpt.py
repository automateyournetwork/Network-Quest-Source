# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Lost. Contour lines stop at a pair of twisting roads cut cleanly
through the folded body. The outer folds have split into grasping mist."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='the-lost'
start(slug,2.54,(0,0,.79))
root=subject(slug,'Unfurl the gaps',{'W01':['sent','true'],'W06':['cut','true']},
             'The fog stretches over the valley when the letter departs, or a distant span breaks. '
             'The shape covers a name on paper. The measured trace remains intact.')
porcelain=col('Milky vellum','e3fcf1',glow=.115)
opal=col('Opalescence','98e0d9',glow=.124)
violet=col('Shadow fold','817dad')
blue=col('Blue chalk','6998c5')
ice=col('Ice fringe','c2faff',glow=.24)
frost=col('Rime','f5fff2',glow=.38)
ink=col('Eye of the storm','171642')
abyss=col('Sundered ink','0a0d29')
iris=col('Spent star','754977',.24)
glint=col('Salt light','fefdec',glow=.98)
glow=col('Waylight','ffbe5f',glow=.49)
trail=col('Eclipsed road','44728f')

# Accordion geography. A column has real folds on each face and depth
# through its torn lower edge, with the sides drawn apart along each cut.
def fold(name, rows, mat, depth=.089):
    # rows from bottom to top, x left/right, projected depth of each edge
    vertices=[]
    for z,a,b,y,w in rows:
        mid=(a+b)*.5
        vertices+=[(a,y,z),(mid,(y+w)/2-.048,z),(b,w,z),
                   (b,w+depth,z),(mid,(y+w)/2+depth-.018,z),(a,y+depth,z)]
    n=len(vertices)
    mesh(name,vertices,m.panels(6,len(rows))+[(5,4,3,2,1,0),tuple(range(n-6,n))],mat,bevel=.007)

# Central mask with two folded valleys, a crown like upturned peaks.
for s in sides:
    def column(name,rows,material,d=.089):
        fold(name,rows if s>0 else [(z,-b,-a,w,y) for z,a,b,y,w in rows],material,d)
    column('Central atlas',[
        (.053 if s<0 else 0,.201,.218,.002,.006),
        (.228,.018,.232,.002,-.01),
        (.444,0,.327,-.106,-.014),
        (.599,0,.213,-.129,-.117),
        (.752,0,.313,-.139,-.093),
        (.877,0,.278,-.15,-.112),
        (1.026,0,.371,-.142,-.043),
        (1.243,0,.335,-.096,-.01),
        (1.378,0,.196,-.011,.054),
        (1.562 if s<0 else 1.525,0,.019,.038,.043)],porcelain if s<0 else ice,.256)
    column('Peak',[(1.11,.076,.283,-.008,.012),
                   (1.294,.12,.355,.007,.007),
                   (1.464,.266,.399,.014,.061),
                   (1.501+(s>.5)*.034,.37,.381,.084,.084)],opal,.118)
    column('Torn end',[(.063,.337,.354,.01,.022),(.271,.127,.321,-.023,.008),
         (.447,.18,.266,-.034,.017)],blue,.127)
# Wisps spiral under the mask, distinct lengths and rhythm.
for i in range(3):
    x=(i-1)*.149
    plume('Hanging vapour',[(x,-.067,.499),(x-.174,-.061,.293),
        (x+.167,-.073,.236),(x-.112,-.06,.085+.057*i)],
          [.083,.11,.047,.006],.75,[ice,opal,frost][i],13,9)
for s in sides:
    for j in range(3):
        a=(j*.058+.383)
        cord('Contour',[(.026*s,-.168,a+.063),(.105*s,-.199,a-.042),
             (.132*s,-.201,a+.112),(.217*s,-.142,a+.073)],.008,blue if j==1 else opal,n=13)
    for j in range(2):
        cord('Contour',[(.034*s,-.149,1.24+j*.076),(.119*s,-.181,1.239+j*.07),
             (.163*s,-.114,1.331+j*.069),(.237*s,-.076,1.291+j*.079)],.009,opal,n=11)
# Two staring abysses, each rimmed with a ring of barely suspended ink.
face=joint('fleeting_face',(0,-.132,.953))
action(face,(5,(1,-6,0),(-.025,0,.016)),(14,(-2,11,0),(.032,0,-.051)),(19,(-1,8,0),(.022,0,-.029)))
for s in sides:
    p=V((s*.146,-.208,1.001))
    rot=(-.393,-s*.171,0)
    ball('Tarnished halo',p,(.143,.108,.231),opal,19,rot)
    ball('Hollow',p+F*.051,(.122,.091,.203),ink,19,rot)
    ball('Inkwell',p+F*.084,(.097,.083,.179),abyss,17,rot)
    arc('Drowned sun',p+F*.161,.057,.014,iris,u=X,v=U,h=.088,n=17)
    ball('Floating lamp',p+F*.174-X*.018+U*.008,(.029,.018,.071),glow,12,rot)
    ball('Afterglow',p+F*.181-X*.021+U*.029,.021,glint,10)
    cord('Cut eyebrow',[(s*.044,-.281,1.152),(s*.171,-.26,1.208),
         (s*.253,-.201,1.322),(s*.299,-.157,1.229)],(.013,.051,.038,.011),trail,n=13,sides=8)
    plume('Salt tear',[(s*.185,-.213,.857),(s*.211,-.181,.768),
        (s*.138,-.179,.72),(s*.197,-.153,.645)],
        [.031,.033,.011,.004],.69,violet,n=10)
ball('Hushed mouth',(0,-.167,.693),(.063,.052,.103),trail,13,(-.357,0,0))
ball('Sigh',(0,-.192,.715),(.042,.049,.069),ink,12,(-.35,0,0))
# An incomplete compass rose and empty cartouche float on the brow.
p=V((0,-.134,1.415))
arc('Ghost compass',p,.098,.013,trail,u=X,v=U,n=27)
for i in range(8):
    t=i*pi/4
    v=X*cos(t)+U*sin(t)
    a=p+F*.023
    line('Compass point',a,a+v*(.143 if i%2==0 else .086),
         .036 if i%2==0 else .023,blue if i%2 else violet,6,.004)
ball('Meridian',p+F*.054,.03,glint,10)
for s in sides:
    side='east' if s>0 else 'west'
    page=joint('page_'+side,(s*.418,.024,1.107))
    action(page,(4,(2,s*4,0)),(13,(-4,s*6,-s*13),(s*.06,0,.051)),
           (19,(-3,s*5,-s*9),(s*.046,0,.045)))
    # A rolled sheet with an exposed ink line and hollow core.
    a=V((s*.662,-.027,1.223))
    q=V((.061*s,.072,1)).normalized()
    barrel('Map scroll',a,.089,.572,porcelain,q,16)
    for z in (-.27,.253):
        barrel('Margin line',a+q*z,.094,.023,trail,q,14)
    p=a+q*.294
    barrel('Hollow core',p,.067,.007,blue,q,14)
    barrel('Cartographic shadow',p+q*.007,.041,.005,violet,q,13)
    # Echo the winding edge inside each side of the negative space.
    column('Far shore',[(.109 if s>0 else .148,.569,.585,.041,.034),
          (.327,.426,.567,.002,-.088),(.456,.423,.582,-.041,-.124),
          (.599,.302,.593,-.086,-.112),(.752,.414,.591,-.071,-.124),
          (.877,.388,.589,-.089,-.131),(1.026,.466,.601,-.047,-.106),
          (1.249,.421,.621,.011,-.056),(1.479,.522,.619,.041,.032),
          (1.503,.58,.595,.083,.074)],ice if s>0 else porcelain,.158)
    column('Folded margin',[(.299,.624,.645,-.059,-.027),
          (.466,.556,.733,-.082,.041),(.599,.573,.803,-.086,.053),
          (.912,.563,.752,-.079,.056),(1.214,.587,.794,-.061,.047),
          (1.396,.577,.718,.019,.046),(1.436,.579,.601,.059,.051)],opal,.111)
    for j in range(3):
        x=.48+j*.049
        cord('Traces above the gap',[(s*x,-.117,1.138),(s*(x+.039),-.157,1.245),
             (s*(x-.03),-.106,1.293),(s*(x+.054),-.067,1.385)],
             .009,blue if j==1 else frost,n=13,sides=5)
    if s<0:
        p=V((-.472,-.152,1.089))
        for k in range(2):
            # Only isolated roofs survive. Their legend is blank.
            u=p+X*((k-.5)*.077)+U*(k*.021)
            block('Dwelling',u,(.057,.052,.064),opal,.003,(-.38,0,0))
            barrel('Roof',u+U*.046,.063,.059,trail,U,4,.006)
        block('Erased legend',p-U*.064,(.19,.029,.038),glint,.007,(-.38,0,0))
    for k in range(2):
        a=.52+.294*k
        for j in range(3):
            x=.452+.075*j
            ball('Erased dots',(s*x,-.163,a+.047*j),.018,trail,8)
    for j in range(2):
        x=s*(.423+j*.17)
        plume('Vanishing trail',[(x,-.072,.623),(x+s*.25,-.049,.458),
              (x-.149*s,-.033,.217),(x+s*.166,-.057,.151+j*.068)],
              [.044,.101,.033,.004],.81,[ice,porcelain][j],n=14,sides=10)
    # A bent arm breaks apart into mist fingers. A spiral with variable
    # radius winds over its distal knuckle, curling clear of the eye.
    arm=joint('curl_'+side,(s*.716,-.029,.991),page)
    if s<0:
        action(arm,(6,(0,-s*9,0)),(14,(0,24,0)),(19,(0,18,0)))
    else:
        action(arm,(6,(0,-s*9,0)),(14,(0,s*28,0)),(19,(0,s*21,0)))
    plume('Forearm',[(s*.688,.033,.714),(s*.859,.031,.833),
          (s*.811,.061,1.233),(s*.953,-.015,1.203)],
          [.095,.192,.117,.009],1,blue,n=12,sides=9)
    p=V((s*.856,-.096,1.06))
    spiral=[p+X*(s*cos(.67+2.64*pi*t)*(.216*(1-t)+.01))+
            U*(sin(.67+2.64*pi*t)*(.216*(1-t)+.01)) for t in (i/27 for i in range(28))]
    sweep('Fog curl',spiral,[.059*(1-i/30) for i in range(28)],ice,8)
    ball('Damp knuckle',(s*.827,-.111,.833),(.139,.118,.146),opal,14)
    for j in range(3):
        x=.816+j*.041
        z=.887-.093*j
        plume('Mist finger',[(s*(x-.03),-.157,z),(s*(x+.177),-.166,z+.081),
              (s*(1.118-.044*j),-.157,z-.108),(s*(.964-.018*j),-.164,z-.183)],
              [.064,.086,.032,.005],.93,[frost,ice,opal][j],13,9)
    for j in range(4):
        ball('Shredded mist',(s*(.79+.104*sin(j*1.42)),.048,.575-j*.077),
             (.025+j*.008,.028,.043),ice if j%2 else opal,10)
save()
