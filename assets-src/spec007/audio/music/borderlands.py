# Copyright 2026 John Capobianco. Code Apache-2.0. Original scores CC-BY-4.0.
"""W01–W16, first book. The G3 waltz in book.py stays in its original hand.
Eighth-note units, a dash rests, / sets length. Numbers of bars start at zero.
"""
from parts import Score
from book import chords


def ridge():
    # A D-Mixolydian road tune. The envelope stamp gives the woodwind
    # its first two notes. Nobody takes the fourth beat at bars 4 and 20.
    song = Score('4/4', 100, 24, 'A post stamp and a hill pipe leave one beat empty for the missing village.', [
        ('Saddle drum','stamp',116,-.12,.174,'road'),
        ('Horsehair','bass',45,.05,.205,'road'),
        ('Ridge lute','gut',24,.32,.138,'road'),
        ('Bridge pin','rivet',14,.47,.046,'road'),
        ('Hill pipe','pipe',74,-.17,.151,'village'),
        ('Atlas','chalumeau',71,.2,.128,'village'),
        ('Long grass','bow',41,-.31,.064,'village'),
    ])
    changes = chords({
        'D':'D2 A3 D4 F#4','Ds':'D2 A3 D4 E4','C':'C3 G3 C4 E4','G':'G2 G3 B3 D4',
        'G/B':'B2 G3 B3 D4','b':'B2 F#3 A3 D4','a':'A2 A3 C4 E4','F':'F#2 A3 D4 F#4',
        'e':'E2 G3 B3 E4','g':'G2 G3 Bb3 D4','A':'A2 G3 C#4 E4','As':'A2 G3 D4 E4',
    }, 'D C G/B Ds   D a G A    b F G D   e g As A    D C G/B D   e G As A')
    song.line('Hill pipe',0,'-/2 A4 D5 F#5/2 E5 D5 | E5/3 C5 G4/2 - A4 | B4/2 A4 G4 - B4 D5/2 | E5/2 D5/4',73)
    song.line('Hill pipe',4,'- A4/2 D5 F#5/2 A5/2 | G5/3 E5 C5/3 A4 | B4 D5/2 G5 F#5/2 D5/2 | E5/4 -/2 C#5/2',69)
    song.line('Atlas',1,'-/4 C4 E4 G4/2 | D4/3 B3 G3/3 | A3/2 D4/3',58)
    song.line('Atlas',4,'F#4/3 D4 - A3/2 | C4/2 E4 G4 A4/2 E4/2 | D4/4 B3/2 G3/2 | A3/3 E4/2 A3/2',59)
    # Fall into the valley. The pipe gets the reply instead of the question.
    song.line('Atlas',8,'- F#3 B3/2 D4/3 E4 | F#4/4 E4 D4 A3/2 | B3/3 D4 G4/2 B4/2 | A4/5 D4/2',74)
    song.line('Atlas',12,'G4/3 F#4 E4 B3 E4/2 | Bb3/3 D4 G4/3 D4 | E4/4 G4/2 F#4 E4 | C#4/3 A3/2 - A3 C#4',71)
    song.line('Hill pipe',9,'-/4 A4/2 D5/2 | G5/3 F#5 D5/2 | F#5/2 E5 D5 -/2 A4/2',57)
    song.line('Hill pipe',13,'-/4 D5/2 Bb4/2 | A4/3 B4 D5/3 | E5/2 C#5/4',60)
    song.line('Hill pipe',16,'-/2 A4 D5 F#5/2 E5 D5 | E5/3 G5 C5/2 E5/2 | D5/2 A4 B4 - G4 B4 D5 | A4/2 D5/4',76)
    song.line('Atlas',16,'D4/3 F#4 E4 D4 A3/2 | C4/4 -/2 G3/2 | G4/3 D4 D4/2 B3/2 | D4/2 F#4/3',63)
    song.line('Hill pipe',20,'- B4 G5/2 F#5 E5 B4/2 | D5/3 B4 G4/2 D5/2 | E5/4 D5/2 B4/2 | A4/3 E5 C#5/2 - A4',69)
    song.line('Atlas',20,'E4/3 G4/2 E4/2 | B3/3 G3 B3 D4 G4/2 | A4/3 G4 E4 D4 A3/2 | E4/2 C#4/2 A3/3',65)
    for i,(root,a,b,c) in enumerate(changes):
        hole = i in (3,19)
        valley = 8 <= i < 16
        song.strike('Horsehair',i,0,root,3.5 if valley else 2.2,73)
        if not hole:
            song.strike('Horsehair',i,4.04,root+12 if i%3 else a-12,2.5,53)
        if valley:
            song.bed('Long grass',i,[a,b,c],7.75,48)
            for j,pitch in enumerate([a,b,c,b]):
                song.strike('Ridge lute',i,[.04,1.12,3.05,5.99][j],pitch,1.21,53-j*3)
        else:
            for j,pitch in enumerate([a,b,c,b,a,c]):
                if hole and j>=3: break
                song.strike('Ridge lute',i,[.07,1.11,3.04,4.08,5.16,6.1][j],pitch,1.12,[63,46,57,62,45,51][j])
        if not valley or i in (10,12,15):
            song.strike('Saddle drum',i,0,'D3',.6,74)
            if i%4 != 3:
                song.strike('Saddle drum',i,1.04 if i%2==0 else 4.08,'A2',.5,57)
                song.strike('Saddle drum',i,5.03,'D3',.59,45)
        if i in (2,6,10,14,18,21,22):
            for j,pitch in enumerate([b+12,c+12,a+12]):
                song.strike('Bridge pin',i,[2,5.04,6.06][j],pitch,.58,52-j*5)
    return song


def masonry():
    # Two landings. Henry's call has five bars, leaving Harriet just
    # enough time to overlap the end before his answer is expected.
    song = Score('6/8',90,30,'Two low winds exchange the watch. Stone steps climb under the second call.',[
        ('Threshold','bass',45,.02,.19,'vault'),
        ('Counterweight','stamp',116,.18,.146,'vault'),
        ('Masons','rock',13,-.4,.085,'vault'),
        ('Grille','zither',15,.41,.109,'vault'),
        ('Henry','chalumeau',71,-.25,.149,'watch'),
        ('Harriet','brass',60,.22,.156,'watch'),
        ('Arch','bow',42,-.08,.078,'watch'),
    ])
    changes = chords({
        'f':'F2 Ab3 C4 F4','Db':'Db3 Ab3 Db4 F4','Eb':'Eb2 Bb3 Eb4 G4','C':'C3 G3 Bb3 E4',
        'c':'C3 G3 C4 Eb4','Ab':'Ab2 Ab3 C4 Eb4','A':'C3 Ab3 C4 Eb4','b':'Bb2 Ab3 Db4 F4',
        'G':'G2 G3 Bb3 Db4','B':'Bb2 F3 Bb3 D4','Fs':'F2 G3 C4 F4','Cs':'C3 G3 Bb3 F4',
    }, 'f Db Eb c C   f A b G C   Ab Eb f B C   Db Ab b Cs C   f Db Eb Ab b   G f Cs C C')
    song.line('Henry',0,'F3/3 C4/2 Ab3 | F3/2 - Ab3 Db4/2 | Eb4/2 Bb3 G3/2 | - C4 Eb4/2 G3/2 | Bb3/3 G3/2',75)
    song.line('Harriet',3,'-/3 Eb4/2 G4 | E4/2 C4/4 | F4/3 C4/2 Ab3 | Eb4/2 - Ab3 C4/2 | Db4/2 Ab3 F3/2',72)
    song.line('Harriet',8,'- G3 Bb3/2 Db4/2 | E4/4 G4/2',70)
    song.line('Henry',6,'-/3 Eb3 G3 Ab3 | Bb3/3 F3/2 | G3/3 Db3/2 | C3/4',62)
    song.line('Henry',10,'C4/2 Ab3 Eb4/3 | Bb3/3 G3/2 | F3 Ab3 C4 F4/2 Eb4 | D4/2 Bb3 F3/3 | G3/4 C4/2',71)
    song.line('Harriet',11,'-/4 Eb4 G4 | Ab4/3 C5/2 | Bb4/3 - D4/2 | E4/4',64)
    # The stamping pattern catches only the first two of three work levels.
    song.line('Harriet',15,'Ab4/3 F4/2 Db4 | C4/2 - Ab3 C4/2 | F4/3 Db4/2 | G4/2 F4/3 | E4/4',71)
    song.line('Henry',16,'-/3 C3 Eb3 G3 | Ab3/2 Bb3 F3/2 | C3/3 G3/2 | -/3 Bb3 G3 E3',63)
    song.line('Henry',20,'F3/3 C4/2 Ab3 | F3/2 - Ab3 Db4/2 | Eb4/2 Bb3 G3/2 | C4/2 Ab3 Eb3/2 | F3/3 Db4/2 C4',75)
    song.line('Harriet',21,'-/3 F4/2 Ab4 | G4/2 Eb4 Bb3/2 | Ab3/3 Eb4/2 C4 | Db4/2 F4 Ab4/2',69)
    song.line('Henry',25,'Bb3/3 Db4/2 Bb3 | Ab3/3 C4/2 | G3 C4/2 Bb3/3 | G3/2 E3 C3/2 | -/3 C3 E3 G3',69)
    song.line('Harriet',25,'G4/3 Bb4/2 G4 | F4/4 | - C4 F4/3 G4 | E4/4 | C4/3',71)
    for i,(r,a,b,c) in enumerate(changes):
        middle = 10<=i<20
        song.strike('Threshold',i,0,r,2.87 if middle else 2.39,73)
        if i%5!=4:
            song.strike('Threshold',i,3.06,a-12,2.06,58)
        if i%5 in (0,1,3):
            song.bed('Arch',i,[a,b,c],5.82,45)
        if not middle or i<15:
            song.strike('Counterweight',i,0,'F2',.92,72)
            if i%5!=4: song.strike('Counterweight',i,3.05,'C3',.66,56)
        if middle:
            for j,pitch in enumerate([a,b,c,b]):
                if i>=15 and j==2: continue
                song.strike('Masons',i,[.05,2.1,4,5.14][j],pitch,.38,[72,58,64,43][j])
        elif i%5!=4:
            song.strike('Masons',i,2.04,c,.48,54)
        if i%5==4:
            song.bed('Grille',i,[a,b,c],2.15,59,.03)
        elif 15<=i<20:
            song.bed('Grille',i,[b,c],1.54,61,3.15)
        else:
            for j,pitch in enumerate([a,b,c,b]):
                song.strike('Grille',i,[1.06,2.11,3.08,5.12][j],pitch,.79,[46,51,59,52][j])
    return song


def reeds():
    # Ripley expects a three-step. The other skiff gets two. In the
    # ballroom the prince turns the accent around, 2+3 against 3+2.
    song = Score('5/8',100,40,'A bassoon misses a dance step. The brass takes its hand over plucked paper.',[
        ('Skiff','bass',45,-.045,.194,'creek'),
        ('Paper','vellum',15,.36,.137,'creek'),
        ('Wax','tick',115,-.36,.077,'creek'),
        ('Ripley','bassoon',70,-.18,.144,'ball'),
        ('Prince','brass',59,.24,.141,'ball'),
        ('Masks','pump',22,-.26,.058,'ball'),
    ])
    changes = chords({
        'c':'C3 G3 C4 Eb4','g':'G2 G3 Bb3 D4','F':'F2 A3 C4 F4','C':'Eb2 G3 C4 Eb4',
        'b':'Bb2 F3 Bb3 D4','f':'F2 Ab3 C4 F4','d':'D2 A3 C4 F4','G':'G2 G3 B3 F4',
        'Eb':'Eb2 Bb3 Eb4 G4','a':'Ab2 Ab3 C4 Eb4','D':'D3 A3 C4 F#4','Gs':'G2 G3 C4 F4',
        'Bb':'Bb2 Ab3 D4 F4','gD':'D2 G3 Bb3 D4',
    }, 'c g F C   F c d G   c b Eb Bb   a f G c   '
       'Eb Bb gD D   g c F Bb   Eb C f c   a F Gs G   c g F C   F d Gs G')
    song.line('Ripley',0,'C3 G3 Eb3 - G3 | D4/2 Bb3 G3/2 | A3 C4/2 F3 A3 | G3/3 - G3',74,.72)
    song.line('Ripley',4,'F3 A3 C4 - A3 | Eb4/2 C4 G3/2 | F3 A3 D4/2 C4 | B3/2 G3/2',72,.74)
    song.line('Prince',2,'-/3 C4 F4 | Eb4/3 | -/3 F4 A4 | G4/3 | D4/3 | -/2 F4/2 D4',55)
    song.line('Ripley',8,'- C3 G3 Eb3 G3 | Bb3/2 D4 F4/2 | G4/2 Eb4 Bb3/2 | D4/3 F3 Ab3',74,.76)
    song.line('Ripley',12,'C4 Eb4/2 Ab3 C4 | Ab3/2 F3/2 C4 | B3 D4/2 G3/2 | C3/3',73,.76)
    song.line('Prince',11,'- F4 D4 Bb3/2 | Ab4/3 | -/2 C5/2 Ab4 | G4/3 F4/2 | Eb4/2 - G4 Bb4',64)
    song.line('Prince',16,'Eb5/2 G4/2 Bb4 | F4/2 D4 F4 Ab4 | G4/2 Bb4 D5/2 | F#4/3 - A4',70)
    song.line('Prince',20,'Bb4/2 G4/2 D4 | Eb4/2 - C4 G4 | A4/3 F4 A4 | Bb4/2 F4/2',72)
    song.line('Ripley',16,'Bb3/2 - G3 Eb3 | D3/2 F3/2 | G3/2 Bb3/2 D4 | A3/3 F#3/2',61,.79)
    song.line('Ripley',20,'G3/2 - D3 G3 | C4/3 Eb4/2 | F3/2 A3 C4/2 | D4/2 Bb3 Ab3/2',65,.79)
    song.line('Ripley',24,'G3/2 Eb4 Bb3/2 | C4/3 G3/2 | Ab3/2 C4 F4/2 | Eb4/2 C4 G3/2',73)
    song.line('Prince',24,'Eb5/3 D5/2 | G4/2 - G4 C5 | Ab4/3 | -/2 Eb4/2 G4',62)
    song.line('Prince',28,'Ab4/2 Eb5/2 C5 | A4/3 F4/2 | C5/2 G4/2 F4 | D4/3',69)
    song.line('Ripley',28,'C3 Eb3 Ab3 C4/2 | F3/3 A3/2 | G3/2 C4 D4/2 | B3/2 - D3 G3',67,.78)
    song.line('Ripley',32,'C3 G3 Eb3 - G3 | D4/2 Bb3 G3/2 | A3 C4/2 F3 A3 | Eb4/3 C4/2',75,.72)
    song.line('Prince',32,'-/2 G4 Eb4/2 | Bb4/3 D4/2 | F4/2 A4 C5/2 | G4/2 - C5 Bb4',64)
    song.line('Ripley',36,'A3 F3 C4 - A3 | F3/2 A3 D4/2 | C4/3 D4/2 | B3/2 - G3/1.5',71,.77)
    song.line('Prince',36,'A4/3 F4/2 | D4/2 - F4 A4 | G4/2 C5/2 | G4/3 D4/2',68)
    for i,(r,a,b,c) in enumerate(changes):
        pivot = 2 if 16<=i<24 or 28<=i<32 else 3
        landing = i%8==7
        song.strike('Skiff',i,.02,r,2.68 if landing else 1.45,72 if i%4 else 78)
        if not landing:
            song.strike('Skiff',i,pivot+.08,a-12,.83,56)
            song.strike('Wax',i,pivot+.02,'Eb5' if pivot==3 else 'C5',.31,51)
        if 12<=i<32 or landing: song.bed('Masks',i,[a,b,c],4.71,44)
        if landing:
            song.bed('Paper',i,[b,c],1.21,57,.09)
        elif pivot==2:
            for j,n in enumerate([a,c,b,c+12]):
                song.strike('Paper',i,[.02,1.06,2.09,4.04][j],n,.58,[54,42,67,47][j])
        else:
            song.bed('Paper',i,[b,c],.78,60,1.09)
            song.strike('Paper',i,2.07,a,.68,48)
            song.bed('Paper',i,[a,c],.81,65,3.08)
            if i%4==2: song.strike('Paper',i,4.1,b+12,.53,47)
    return song


def silver():
    # Seven-bar breaths. The two harps approach a common pulse, break
    # away from it in pairs, and find it again with one strand removed.
    song = Score('9/8',125,28,'Two bright harps pull apart, lose a strand and find the same pulse again.',[
        ('Roots','velvet',89,-.04,.134,'trunk'),
        ('Canopy','bow',48,.11,.064,'trunk'),
        ('Fallen twig','rock',13,-.32,.066,'trunk'),
        ('West silk','wire',46,-.39,.169,'threads'),
        ('East silk','harp',46,.38,.16,'threads'),
        ('The vacant seat','wind',77,-.1,.115,'threads'),
    ])
    changes = chords({
        'B':'B2 F#3 C#4 D#4','D':'D#3 F#3 B3 D#4','E':'E2 B3 D#4 G#4','A':'A#2 F#3 A#3 C#4',
        'g':'G#2 B3 D#4 F#4','C':'C#3 G#3 B3 E#4','c':'C#3 G#3 B3 E4','F':'F#2 A#3 C#4 F#4',
        'Fs':'F#2 B3 C#4 F#4','G':'G#2 B3 E4 G#4','d':'D#3 F#3 A#3 D#4',
    }, 'B C D E g Fs F    g d E D c C F    E G D g c Fs F    B C D E g Fs F')
    song.line('West silk',0,'B4 F#5/2 D#5/2 C#5 B4/2 | - G#4 C#5 E#5/2 G#5 C#5/2 | B4/2 D#5 F#5/2 C#5 B4/3',74)
    song.line('West silk',3,'G#4 B4 E5 B5/2 G#5 E5/2 | D#5/3 - F#5 B4 G#4/2 | -/3 B4 C#5 F#5 B5/2 | A#5/2 F#5 C#5/3',67)
    song.line('East silk',0,'-/3 F#4/2 B4 D#5/2 F#5 | G#5/2 E#5 C#5/2 G#4 E#4/2 | - F#4 B4 D#5/3 F#5/2 D#5',68)
    song.line('East silk',3,'-/2 G#4 B4/2 D#5 B4 G#4/2 | B4/2 D#5 G#5/2 D#5 B4/3 | F#4/2 C#5 B4/2 F#4 C#4/2 | F#4/2 C#5 A#4/3 C#5/2',67)
    song.line('The vacant seat',4,'-/3 D#4/3 F#4/3 | B4/4 C#5/2 B4/2 | A#4/6',55)
    song.line('West silk',7,'G#4/2 B4 D#5/2 G#5 B5/3 | A#5/3 F#5/2 D#5 A#4/2 | B4 G#4 E4 B4/3',66)
    song.line('West silk',10,'-/3 F#4/2 B4 F#5/2 | E5/3 C#5/2 B4 G#4/2 | -/3 E#4 G#4 C#5 E#5/2 | F#5/6',63)
    song.line('East silk',7,'-/3 G#4 B4 D#5/2 | -/3 A#4/3 | B4/2 E5 G#5/2',59)
    song.line('East silk',11,'-/6 C#5 E5 G#5 | C#6/2 G#5 E#5/3 C#5/2 | A#4/3 F#4/3 C#4/2',60)
    song.line('The vacant seat',7,'B3/3 D#4/2 F#4 G#4/3 | F#4/5 D#4/3 | E4/3 B4/5 | F#4/4 D#4/2 B3/3',71)
    song.line('The vacant seat',11,'C#4/3 G#4/3 E4/3 | E#4/4 C#4 G#3/3 | A#3/4 C#4/3',67)
    song.line('West silk',14,'E5/2 B4/2 G#5/2 B5 G#5 E5 | B5/2 G#5/2 E5/2 B4 G#4 E4 | F#4/2 B4/2 D#5/2 F#5 B5 D#5',71)
    song.line('East silk',14,'- B4/2 G#4/2 E4/2 G#4 B4 | - E4/2 B4/2 E5/2 G#5 B5 | - D#5/2 B4/2 F#4/2 B4 F#4',69)
    song.line('West silk',17,'G#5/2 D#5/2 B4/2 G#4 B4 D#5 | E5/2 B4/2 C#5/2 E5 G#5 B5 | C#6/2 B5/2 F#5/2 C#5/3 | A#4/3 C#5/2 F#5/3',72)
    song.line('East silk',17,'- G#4/2 B4/2 D#5/2 F#5 B5 | - G#5/2 E5/2 B4/2 G#4 E4 | - F#4/2 B4/2 C#5/2 F#5 B5 | F#5/3 C#5/2 A#4/3',68)
    song.line('The vacant seat',18,'-/3 G#4/4 E4/2 | F#4/3 C#4/3 B3/3 | A#3/6',59)
    song.line('West silk',21,'B4 F#5/2 D#5/2 C#5 B4/2 | - G#4 C#5 E#5/2 G#5 C#5/2 | B4/2 D#5 F#5/3 B5/3',73)
    song.line('East silk',21,'F#4 D#5/2 B4/2 A#4 F#4/2 | - E#4 G#4 C#5/2 E#5 G#4/2 | F#4/2 B4 D#5/3 F#5/3',67)
    song.line('West silk',24,'G#5/2 B5 E5/3 G#4/2 | B4 D#5 G#5 B5/2 G#5 D#5/2 | B4/3 C#5 F#5 C#5 B4/3 | A#4/3 F#4/2 C#5 F#5/2',68)
    song.line('East silk',24,'B4/2 D#5 G#4/3 E4/2 | G#4 B4 D#5 F#5/2 D#5 B4/2 | F#4/3 B4 C#5 F#4 C#4/3 | F#4/3 C#4/2 A#3 C#4/2',62)
    song.line('The vacant seat',21,'D#4/4 C#4/2 B3/3 | C#4/3 G#4/5 | F#4/6',56)
    song.line('The vacant seat',24,'E4/3 D#4/2 E4 B3/3 | G#3/3 B3/3 D#4/3 | C#4/4 B3/4 | A#3/3 C#4/3',60)
    for i,(r,a,b,c) in enumerate(changes):
        song.strike('Roots',i,0,r,8.88,63)
        # Only the low branch survives in bars 10 and 11.
        song.bed('Canopy',i,[a] if i in (9,10) else [a,b,c],8.94,43 if i<14 else 51)
        if 7<=i<=20:
            song.strike('Fallen twig',i,0,a,.45,51)
            if i not in (9,10,13): song.strike('Fallen twig',i,4.08 if i>=14 else 6.18,b,.41,46)
            if 14<=i<=19: song.strike('Fallen twig',i,6.03,c,.38,42)
    return song


def crowns():
    # A valley seen in long half-notes, E minor. Two opposed string lines
    # trade the fifth, then yield to the dry, close fifths at the temple.
    song = Score('3/2',90,18,'Bowed strings stretch across the pass. A dry plucked answer climbs the temple steps.',[
        ('Shelter','velvet',89,.025,.135,'steps'),
        ('Relief','gut',24,.24,.142,'steps'),
        ('Sandstone','rock',13,-.37,.096,'steps'),
        ('First crown','bow',40,-.22,.147,'summit'),
        ('Second crown','bow',42,.21,.159,'summit'),
        ('West silk','wire',46,-.42,.105,'summit'),
        ('Ibis','reed',69,.09,.128,'summit'),
    ])
    changes = chords({
        'e':'E2 B3 E4 G4','D':'D2 A3 D4 F#4','C':'C3 G3 C4 E4','B':'B2 F#3 B3 D#4',
        'G':'G2 B3 D4 G4','a':'A2 A3 C4 E4','b':'B2 F#3 B3 D4','F':'F#2 A3 C4 E4',
        'A':'A2 A3 C4 F#4','Bs':'B2 A3 B3 E4',
    }, 'e D C G a B   e b C B F B   e D C A Bs B')
    song.line('First crown',0,'B4/4 E5/6 D5/2 | A4/6 F#4/4 G4/2 | E4/4 G4/3 A4 B4/4',72,.99)
    song.line('Second crown',0,'E3/6 G3/4 B3/2 | D4/4 A3/6 F#3/2 | G3/5 E3/3 C3/4',68,.99)
    song.line('First crown',3,'D5/7 B4 G4/4 | A4/6 C5/2 B4 A4 G4/2 | F#4/4 D#4/6',70,.98)
    song.line('Second crown',3,'B3/4 G3/4 D3/4 | E3/5 A3/3 C4/4 | B3/6 F#3/4',67,.98)
    song.line('Ibis',4,'-/8 E4/2 C4/2 | B3/4 -/2 D#4/2 F#4/2 D#4/2',55)
    song.line('Second crown',6,'E3/4 B3/6 A3/2 | F#3/7 D3/4 | C3/8',60,.96)
    song.line('First crown',6,'G4/6 E4/4 | D4/6',55,.98)
    # The temple in close view. A major third on B lifts sharply out of C.
    song.line('Ibis',6,'-/4 E4 B3 C4/2 B3/3 | D4/3 F#4 D4/2 B3/4 | G4/4 E4/2 C4/2 B3 C4 E4/2',67,.8)
    song.line('Ibis',9,'D#4/3 F#4 B3/4 -/2 B3 C4 | A3/2 C4/2 F#4/3 E4 C4 A3/2 | B3/6 -/3 D#4 F#4 B4',71,.78)
    song.line('First crown',12,'B4/4 E5/6 D5/2 | A4/6 F#4/4 G4/2 | C5/5 B4 G4/2 E4/4',74,.985)
    song.line('Second crown',12,'E3/4 B3/6 A3/2 | D4/4 A3/6 F#3/2 | E3/4 G3/3 A3 C4/4',67,.985)
    song.line('First crown',15,'F#4/4 A4/4 C5/3 B4 | E5/6 B4/4 A4/2 | F#4/6 D#4/4 F#4/2',70,.985)
    song.line('Second crown',15,'A3/6 F#3/2 E3/4 | B3/4 A3/2 F#3/2 E3/4 | D#3/6 F#3/2 B3/4',69,.985)
    song.line('Ibis',15,'C4/3 E4 C4/4 | -/4 B3/2 E4/4 | D#4/3 B3/3',54)
    for i,(r,a,b,c) in enumerate(changes):
        dry = 6<=i<12
        if i not in (9,10):
            song.strike('Shelter',i,0,r,6.37 if dry else 11.88,52 if dry else 64)
        if i not in (8,9,10,11):
            for j,n in enumerate([a,b,c,b+12,c,a]):
                if i in (5,7,17) and j>1: break
                song.strike('West silk',i,[.1,1.08,3.05,5,7.09,9.06][j],n,1.64,[60,51,55,44,53,39][j])
        if dry:
            for j,n in enumerate([r,r+12,b,a,c,b,a,r+12]):
                song.strike('Relief',i,[0,1.03,2,4.13,6.05,7,8,10.07][j],n,.89,[75,53,51,68,59,43,65,51][j])
            for j,n in enumerate([b,c,a,b,a]):
                song.strike('Sandstone',i,[.07,3.88,5,8.06,10.95][j],n,.59,[71,59,51,67,42][j])
        else:
            song.bed('Relief',i,[r+12,a if b==r+12 else b],2.81,55,.04)
            song.bed('Relief',i,[a,c],1.95,44,8.13)
    return song


def banners():
    # A fast hawker and his answer under opposing awnings. Then the
    # session opens in half time. The long sash gets an extra answer.
    song = Score('4/4',125,32,'A quick market call and two drums argue over one long ceremonial sash.',[
        ('Judicial drum','drum',47,.16,.178,'chamber'),
        ('Awning drum','tabor',117,-.37,.128,'chamber'),
        ('Banner poles','bass',45,-.06,.206,'chamber'),
        ('Spun silk','gut',107,.34,.138,'chamber'),
        ('Hawker','call',56,-.14,.135,'square'),
        ('Broker','pipe',77,.27,.143,'square'),
        ('Gallery','pump',21,-.28,.061,'square'),
    ])
    changes = chords({
        'C':'C3 G3 C4 E4','Db':'Db3 Ab3 Db4 F4','b':'Bb2 G3 Bb3 E4','f':'F2 Ab3 C4 F4',
        'Ab':'Ab2 Ab3 C4 Eb4','g':'G2 G3 Bb3 Db4','F':'F2 A3 C4 F4','G':'G2 F3 B3 D4',
        'Eb':'Eb2 Bb3 Eb4 G4','Bb':'Bb2 F3 Bb3 D4','A':'A2 A3 C4 F4','D':'D3 A3 C4 F4',
        'Cs':'C3 G3 Bb3 F4','Go':'G2 G3 B3 F4',
    }, 'C Db C b   f Db g G   C b f Ab   Eb Bb Cs C   '
       'F A Bb C   D Bb Cs C   C Db C b   f Db Go G')
    song.line('Hawker',0,'- G4 C5/1.5 Db5/0.5 E5 G5/2 E5 | F5/3 Db5 Ab4/2 F4/2 | G4/3 E4 C4/2 - G4 | Bb4/2 E5/2 C5 G4/2',73,.8)
    song.line('Hawker',4,'- Ab4 C5/1.5 Eb5/0.5 F5 Ab5/2 F5 | Db5/3 Ab4 F4/2 - Db4 | Bb3 Db4 G4/2 Bb4/3 | B4/2 G4/3 - F4 D4',70,.79)
    song.line('Broker',1,'-/4 F4/2 Ab4/2 | E5/2 C5/2 G4/2 C5 E5 | D5/2 C5/2 Bb4/3',61)
    song.line('Broker',5,'-/4 Ab4 Db5 F5/2 | Db5/4 G4/2 | D5/3 B4 G4/2',61)
    song.line('Broker',8,'- E5 G5/1.5 F5/0.5 E5 Db5/2 C5 | Bb4/3 C5 E5/2 G5/2 | F5/3 C5 Ab4/2 - F4 | Eb5/3 C5 Ab4/2 Bb4 C5',72)
    song.line('Broker',12,'G5/2 Eb5/2 Bb4 G4/2 Eb4 | F4 Bb4 D5/2 F5/3 D5 | C5/3 Bb4 G4/3 F4 | E4/4 -/2 G4 C5',70)
    song.line('Hawker',9,'-/4 G4 E4/2 C4 | - F4 Ab4/2 C5/3 | -/4 C4 Eb4/2',56,.78)
    song.line('Hawker',12,'Eb4/3 Bb3 G3/2 | D4/3 F4 -/2 Bb3 D4 | F4/2 - C4 G3/3 | C4/4',62)
    song.line('Hawker',16,'F4/6 C4/2 | A4/4 C5/4 | Bb4/4 D5/3 F5 | E5/4 C5/2 G4/2',67)
    song.line('Broker',17,'-/4 A4 G4 F4/2 | D4/3 F4 Bb4/3 | C5/4 G5/3',63)
    song.line('Hawker',20,'A4/4 F4/3 D4 | Bb3/3 D4 F4/2 Bb4/2 | G4/4 F4/4 | E4/5',68)
    song.line('Broker',20,'F5/5 E5 D5/2 | F5/3 D5 Bb4/2 - F4 | G4 C5/2 F5/2 C5 Bb4/2 | G4/4 E5/3',68)
    song.line('Hawker',24,'- G4 C5/1.5 Db5/0.5 E5 G5/2 E5 | F5/3 Db5 F5/2 Ab5/2 | G5/3 E5 C5/2 - G4 | Bb4/2 E5/2 C5 G4/2',74,.8)
    song.line('Broker',24,'E4/3 G4 - C5 G4/2 | Ab4/3 F4 Db4/2 F4/2 | E4/2 G4 C5 E5/3 | D5/2 C5 G4/2 E4 G4/2',65)
    song.line('Hawker',28,'- F4 Ab4/2 C5 F5/2 C5 | Db5/2 F5/2 Db5 Ab4/2 | B4/3 G4 F4/2 B4 D5 | G5/2 F5 D5 B4/2 - G4',70,.8)
    song.line('Broker',28,'C5/4 Ab4/2 C5/2 | F4/2 Ab4 Db5 F5/3 | D5/2 B4/2 G4/3 | B4/2 G4/2 D4/3',63)
    for i,(r,a,b,c) in enumerate(changes):
        court = 16<=i<24
        song.strike('Banner poles',i,.04,r,4.06 if court else 2.49,78)
        if not court:
            song.strike('Banner poles',i,4.04,a-12,1.37,61)
            if i%2: song.strike('Banner poles',i,6.51,r+12,.91,53)
        if court or i in (6,7,14,15,30,31): song.bed('Gallery',i,[a,b,c],7.89,51)
        if court:
            song.bed('Spun silk',i,[a,b,c],1.95,58,.15)
            song.bed('Spun silk',i,[b,c+12],1.63,49,5.03)
        else:
            for j,n in enumerate([a,b,c,b,a,c,b]):
                song.strike('Spun silk',i,[.09,1.01,2.53,3.09,4.09,5.57,7.06][j],n,.69,[59,44,48,57,47,61,45][j])
        song.strike('Judicial drum',i,0,'C2',1.3,85 if court else 67)
        if court or i%2==1: song.strike('Judicial drum',i,4.1,'G2',.91,58)
        if not court or i in (19,22,23):
            pattern = [(1.06,'C4',49),(3.03,'F3',67),(5.55,'C4',46),(6.13,'F3',54)]
            if i%4==3: pattern=[(2,'G3',57),(2.53,'C4',38),(3.06,'G3',51),(7,'F3',59)]
            for at,n,v in pattern: song.strike('Awning drum',i,at,n,.4,v)
    return song


def branches():
    # Two queues in 2/4. Upper flute plays the opening in little
    # sixteenths. The second queue is a lower, displaced imitation.
    # At the concert the tune branches between the two instruments.
    song = Score('2/4',96,48,'Two flutes pass a skipping tune from desk to desk. A single flute finishes it.',[
        ('Footlights','bass',45,-.04,.192,'seats'),
        ('Sashes','tabor',117,.36,.084,'seats'),
        ('Lyre','harp',46,-.29,.127,'seats'),
        ('Gallery','bow',48,.19,.061,'seats'),
        ('Rose','concert',73,-.24,.154,'stage'),
        ('Cobalt','wind',74,.26,.149,'stage'),
        ('Usher','bassoon',70,.02,.109,'stage'),
    ])
    changes = chords({
        'B':'Bb2 F3 Bb3 D4','D':'D3 F3 Bb3 D4','F':'F2 A3 C4 F4','F7':'F2 A3 C4 Eb4',
        'C':'C3 G3 C4 E4','c':'C3 G3 Bb3 Eb4','E':'Eb2 G3 Bb3 Eb4','g':'G2 G3 Bb3 D4',
        'd':'D2 A3 C4 F4','G':'G2 B3 D4 F4','A':'A2 G3 C4 Eb4','a':'A2 A3 C4 F4',
        'BF':'F2 F3 Bb3 D4','Bs':'Bb2 F3 C4 Eb4','Fs':'F2 Bb3 C4 Eb4',
    }, 'B C D E   g C F F7   B F D E   c F B F7   '
       'g d E B   c G c F7   E D c B   G c Fs F7   '
       'B C D E   g C F F7   E D c BF   E c Fs F7')
    song.line('Rose',0,'- F4 Bb4/0.5 C5/0.5 D5 | E5/2 C5 G4 | F4 Bb4/0.5 C5/0.5 D5/2 | Eb5/3',75)
    song.line('Rose',4,'D5 G5/2 F5 | E5/2 D5 C5 | A4/2 C5/2 | F5/3',71)
    song.line('Cobalt',2,'- D4 F4/0.5 G4/0.5 Bb4 | G4/2 Eb4 Bb3 | G3 D4/0.5 G4/0.5 Bb4/2 | G4/3',65)
    song.line('Cobalt',6,'F4 C5/2 A4 | Eb4/3 F4 | D4/2 F4/2 | A4/3',62)
    song.line('Rose',8,'- F4 Bb4/0.5 C5/0.5 D5 | C5/2 A4 F4 | Bb4/3 D5 | G5/2 Eb5 Bb4',73)
    song.line('Rose',12,'- G4 C5 Eb5 | A4/2 C5/2 | Bb4/3 | -/2 C5 A4',69)
    song.line('Cobalt',10,'- D4 F4/0.5 G4/0.5 Bb4 | G4/2 Eb4 Bb3 | C4/3 G4 | F4/2 Eb4/2 | D4/2 F4/2 | Eb4/3',61)
    song.line('Usher',14,'Bb3/2 F3/2 | A3/2 F3/2 | G3/2 D4/2 | C4/3 A3 | Bb3 Eb4/2 D4 | F3/3',65)
    song.line('Cobalt',16,'D4 G4 Bb4/2 | A4/3 | - G4 Bb4 Eb5 | D5/2 Bb4 F4',73)
    song.line('Cobalt',20,'Eb4 G4 C5/2 | B4/2 D5 F5 | Eb5/3 C5 | A4/3',69)
    song.line('Usher',20,'G3 C4/2 Eb4 | D4/2 B3/2 | C4/3 G3 | F3/2 C4/2',62)
    song.line('Rose',22,'-/2 G5 Eb5 | C5/2 A4 F4 | Bb4/2 G5/2 | F5/2 D5/2 | Eb5/3 G5 | D5/3',68)
    song.line('Cobalt',24,'G4/3 | - D4 F4 Bb4 | G4/2 Eb4/2 | F4/2 D4/2',64)
    song.line('Rose',28,'- D5 G5 B5 | G5/2 Eb5 C5 | F5/2 Eb5 C5 | A4/3',67)
    song.line('Usher',28,'G3 B3 D4/2 | C4/2 G3/2 | Bb3/2 G3/2 | A3/3 F3',64)
    # One shared tune. The first flautist steps away after the exchange.
    song.line('Rose',32,'- F4 Bb4/0.5 C5/0.5 D5 | | F4 Bb4/0.5 C5/0.5 D5/2 | | D5 G5/2 F5 | | A4/2 C5/2',76)
    song.line('Cobalt',33,'E5/2 C5 G4 | | Eb5/3 | | E5/2 D5 C5 | | F5/3',78)
    song.line('Usher',32,'D4/3 | C4/2 E3/2 | F3/2 Bb3/2 | G3/2 Eb3/2 | G3/3 | C4/3 | F3 C4 A3/2 | F3/3',57)
    song.line('Cobalt',40,'G5/2 Eb5 Bb4 | F5/2 D5 Bb4 | - G4 C5/0.5 D5/0.5 Eb5 | D5/3',76)
    song.line('Cobalt',44,'G4 Bb4/2 Eb5 | C5/2 G4/2 | Bb4/2 C5 Eb5 | A4/3 F4',73)
    song.line('Usher',40,'Eb3 G3 Bb3/2 | D3/2 Bb3/2 | C3/3 G3 | F3/2 D4/2 | Eb4/2 Bb3/2 | G3/2 C4/2 | F3/3 | A3/2 C4/2',58)
    for i,(r,a,b,c) in enumerate(changes):
        song.strike('Footlights',i,0,r,2.68 if i%4==3 else 1.61,72 if i%2==0 else 63)
        if i%4 in (0,2) and i<40:
            song.strike('Footlights',i,2.11,r+12,.92,49)
        if 16<=i<32 or i>=40:
            song.bed('Gallery',i,[a,b,c],3.9,45 if i<28 else 49)
        if 16<=i<24 or i%4==3:
            song.bed('Lyre',i,[a,c],1.65,62,.08)
            song.strike('Lyre',i,2.08,b,.89,48)
        else:
            for j,n in enumerate([a,b,c,b+12]):
                song.strike('Lyre',i,[.1,1.1,2.03,3.12][j],n,.82,[55,46,63,41][j])
        if i%4!=3 and i not in range(16,24) and i<40:
            song.strike('Sashes',i,2.06,'F3',.44,58)
            if i%2==0: song.strike('Sashes',i,3.57,'Bb3',.32,41)
    return song
