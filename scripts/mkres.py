'''Regenerates android/res. Only needed after changing an icon: pip install opencv-python-headless numpy'''
import cv2,numpy as np,os,shutil
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R=ROOT+'/android/res'; shutil.rmtree(R,ignore_errors=True)
def d(p): os.makedirs(f'{R}/{p}',exist_ok=True); return f'{R}/{p}'
G=ROOT+'/gaia'
# launcher icon: dot grid (like the home screen) on an orange gradient - our own design, not Mozilla's logo
S=432
def dots(img,col,cx,cy,step,r):
    for i in range(3):
        for j in range(3): cv2.circle(img,(int((cx+(i-1)*step)*16),int((cy+(j-1)*step)*16)),int(r*16),col,-1,cv2.LINE_AA,4)
y,x=np.mgrid[0:S,0:S]/S; t=((x+y)/2)[...,None]
bg=((1-t)*np.array([20,150,255])+t*np.array([60,70,235])).astype(np.uint8)
fg=np.zeros((S,S,4),np.uint8); fg[...,:3]=255; a=np.zeros((S,S),np.uint8); dots(a,255,S/2,S/2,62,22); fg[...,3]=a
cv2.imwrite(d('drawable-xxxhdpi')+'/ic_bg.png',bg); cv2.imwrite(d('drawable-xxxhdpi')+'/ic_fg.png',fg)
st=np.zeros((96,96,4),np.uint8); st[...,:3]=255; a=np.zeros((96,96),np.uint8); dots(a,255,48,48,28,10); st[...,3]=a; cv2.imwrite(d('drawable-xxxhdpi')+'/ic_stat.png',st)
leg=bg.copy(); dots(leg,(255,255,255),S/2,S/2,100,36); m=np.zeros((S,S),np.uint8); cv2.circle(m,(S//2,S//2),S//2-4,255,-1,cv2.LINE_AA)
cv2.imwrite(d('mipmap-xxxhdpi')+'/ic_launcher.png',cv2.resize(np.dstack([leg,m]),(192,192),interpolation=cv2.INTER_AREA))
open(d('mipmap-anydpi-v26')+'/ic_launcher.xml','w').write('<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@drawable/ic_bg"/><foreground android:drawable="@drawable/ic_fg"/></adaptive-icon>')
shutil.copy(G+'/clock/style/icons/clock_189.png',d('mipmap-xxxhdpi')+'/ic_clock.png')
import glob; c=sorted(glob.glob(G+'/calendar/style/icons/*189*.png')+glob.glob(G+'/calendar/style/icons/*142*.png')); shutil.copy(c[-1],d('mipmap-xxxhdpi')+'/ic_calendar.png')
HERE=ROOT+'/web'
shutil.copy(G+'/communications/dialer/style/icons/dialer_189.png',d('mipmap-xxxhdpi')+'/ic_phone.png')
shutil.copy(G+'/communications/contacts/style/icons/contacts_189.png',d('mipmap-xxxhdpi')+'/ic_contacts.png')
shutil.copy(G+'/sms/icons/sms_189.png',d('mipmap-xxxhdpi')+'/ic_messages.png')
shutil.copy(G+'/settings/style/icons/settings_189.png',d('mipmap-xxxhdpi')+'/ic_settings.png')
shutil.copy(G+'/music/img/icons/music_189.png',d('mipmap-xxxhdpi')+'/ic_music.png')
shutil.copy(G+'/gallery/style/icons/gallery_189.png',d('mipmap-xxxhdpi')+'/ic_gallery.png')
shutil.copy(G+'/video/style/icons/video_189.png',d('mipmap-xxxhdpi')+'/ic_video.png')
shutil.copy(G+'/email/style/icons/email_189.png',d('mipmap-xxxhdpi')+'/ic_email.png')
shutil.copy(G+'/costcontrol/style/icons/costcontrol_189.png',d('mipmap-xxxhdpi')+'/ic_usage.png')
shutil.copy(HERE+'/calculator/icon.png',d('mipmap-xxxhdpi')+'/ic_calculator.png')
shutil.copy(G+'/default_theme/wallpapers/Illus_Flow2_Orange.jpg',d('drawable-nodpi')+'/wallpaper.jpg')
open(d('values')+'/styles.xml','w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources><style name="App" parent="@android:style/Theme.Material.Light.NoActionBar"><item name="android:colorAccent">#ff00aac5</item><item name="android:windowBackground">@android:color/black</item></style></resources>')
