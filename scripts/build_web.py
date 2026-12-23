'''Turns the original Gaia sources in gaia/ into WebView-ready assets in build/assets.'''
import os,re,shutil,json
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC=ROOT+'/gaia'; HERE=ROOT+'/web'; OUT=ROOT+'/build/assets/web'
EXTRA=['communications','sms','settings','music','gallery','video','email','costcontrol']
APPS={'homescreen':'homescreen','clock':'clock','calendar':'calendar','theme':'default_theme',**{a:a for a in EXTRA}}
LISTED=['clock','calendar','communications','sms','settings','music','gallery','video','email','costcontrol','calculator']
PRUNE=re.compile(r'(chai|jsdoc\.json|/gaia_grid/js/(grid_view|grid_zoom|grid_dragdrop|grid_layout|items))')
MAP=[('-moz-margin-start','margin-inline-start'),('-moz-margin-end','margin-inline-end'),('-moz-padding-start','padding-inline-start'),
 ('-moz-padding-end','padding-inline-end'),('offset-inline-start','inset-inline-start'),('offset-inline-end','inset-inline-end'),
 ('-moz-user-select','user-select'),('-moz-box-sizing','box-sizing'),('::-moz-placeholder','::placeholder'),('::-moz-selection','::selection'),
 (':-moz-focusring',':focus-visible'),('::-moz-range-thumb','::-webkit-slider-thumb'),('::-moz-range-track','::-webkit-slider-runnable-track'),
 ('::-moz-progress-bar','::-webkit-progress-value'),('-moz-calc(','calc('),('0 0 -moz-available','0 0 100%'),('-moz-available','-webkit-fill-available'),('-moz-fit-content','fit-content'),('-moz-min-content','min-content'),(':-moz-any(',':is('),('-moz-border-start','border-inline-start'),('-moz-border-end','border-inline-end'),('-moz-hyphens','hyphens'),('-moz-appearance','appearance')]
def css(s):
    for a,b in MAP: s=s.replace(a,b)
    s=re.sub(r':-moz-dir\(',':dir(',s)
    # an unknown pseudo-element would invalidate its whole rule
    s=re.sub(r'[^{},;/]*::-moz-(focus-inner|range-progress)\s*,','',s)
    s=re.sub(r',[^{},;/]*::-moz-(focus-inner|range-progress)(?=\s*\{)','',s)
    return s
def url(s): return re.sub(r'app://([a-z0-9-]+)\.gaiamobile\.org(?=/[^"\']*\.(css|js|png|svg|jpg|ttf|woff|json))',r'https://\1.gaia.localhost',s)
shutil.rmtree(ROOT+'/build/assets',ignore_errors=True)
shim=open(HERE+'/shim.js').read().replace("w.__gaiaApps || ['clock', 'calendar']",json.dumps(LISTED))
statics=shim.split('//@statics-begin')[1].split('//@statics-end')[0]
fonts=open(HERE+'/fonts.css').read() if os.path.exists(HERE+'/fonts.css') else ''
for name,src in APPS.items():
    root=f'{SRC}/{src}'
    for d,_,fs in os.walk(root):
        for f in fs:
            p=os.path.join(d,f); rel=os.path.relpath(p,root)
            if PRUNE.search('/'+rel) or re.search(r'x-ps(accent|bidi)',rel): continue
            if name=='theme' and not rel.startswith('shared/elements'): continue
            o=f'{OUT}/{name}/{rel}'; os.makedirs(os.path.dirname(o),exist_ok=True)
            if f.endswith(('.css','.js','.html')):
                s=open(p,encoding='utf8').read()
                s=url(css(s)).replace("'FiraSans'","'Fira Sans'")
                if f.endswith('.css'): s=re.sub(r'(?i)(?<![\w-])sans-serif',"'Fira Sans',sans-serif",s)
                if f.endswith('.html') and '<head>' in s:
                    s=re.sub(r'(, )?(fr-x-psaccent|ar-x-psbidi):\d+','',s)
                    s=re.sub(r'<head>',lambda m:'<head><meta charset="utf-8">'+('<script src="/gaia-shim/settings.js"></script>' if name in EXTRA else '')+'<script src="/gaia-shim/shim.js"></script>'+('<script src="/gaia-shim/device.js"></script>' if name in EXTRA else '')+'<link rel="stylesheet" href="/gaia-shim/fixes.css">',s,count=1)
                if f=='component_utils.js': s=open(HERE+'/component_utils.js').read()
                if name=='calendar' and f=='bundle.js':
                    assert '_alarmAddThresholdHours: 48' in s; s=s.replace('_alarmAddThresholdHours: 48','_alarmAddThresholdHours: 87600')
                if name=='sms' and rel=='views/shared/js/utils.js':
                    k='() => shimHostIframe.contentWindow.bootstrap(appInstanceId)'; assert k in s
                    s=s.replace(k,'() => new Promise(r => (function w() { var c = shimHostIframe.contentWindow; c.bootstrap ? r(c.bootstrap(appInstanceId)) : setTimeout(w, 30); })())')
                if name in EXTRA: s=re.sub(r"(?<=[Ii]mage)\.src = ''|(?<=\boriginal)\.src = ''|(?<=\bimg)\.src = ''",".removeAttribute('src')",s)
                if name=='settings':
                    s=s.replace('[for (p of pat) new SingleMatchPattern(p)]','pat.map(p => new SingleMatchPattern(p))')
                    s=re.sub(r"\[for \(app of apps\)\s*if \(matched = this\._matchContentScripts\(contentScripts, app\)\)\s*(\{ app: app, contentScripts: matched \})\s*\]",r"[].concat(...apps.map(app => (matched = this._matchContentScripts(contentScripts, app)) ? [\1] : []))",s)
                if name=='music' and f=='music-artwork.js':
                    s=s.replace("var onImageLoad = (evt) => {","var onImageLoad = (evt) => {\n    var target = evt.target;").replace("newActiveImage = evt.target.closest","newActiveImage = target.closest").replace("oldActiveImage.src = null","oldActiveImage.removeAttribute('src')")
                if name=='costcontrol': s=s.replace("'app://costcontrol.gaiamobile.org'","location.origin")
                if name=='email' and 'worker-bootstrap' in f: s=statics+'\n'+s
                if f=='caldav_worker.js': s=statics+'\n'+s
                open(o,'w',encoding='utf8').write(s)
            else: shutil.copy(p,o)
    if name!='theme':
        os.makedirs(f'{OUT}/{name}/gaia-shim',exist_ok=True)
        open(f'{OUT}/{name}/gaia-shim/shim.js','w').write(shim)
        if name in EXTRA:
            for a,z in (('device.js','device.js'),('settings-defaults.js','settings.js')): shutil.copy(f'{HERE}/{a}',f'{OUT}/{name}/gaia-shim/{z}')
            shutil.copy(HERE+'/sharedworker.js',f'{OUT}/{name}/gaia-shim/')
        fx=f'{HERE}/fixes-{name}.css'
        open(f'{OUT}/{name}/gaia-shim/fixes.css','w').write(fonts+(open(HERE+'/fixes-extra.css').read() if name in EXTRA else '')+(open(fx).read() if os.path.exists(fx) else ''))
        if os.path.isdir(HERE+'/fonts'): shutil.copytree(HERE+'/fonts',f'{OUT}/{name}/gaia-shim/fonts')
# sample media for Gallery and Music: files that ship with Gaia
def media(app,items):
    d=f'{OUT}/{app}/gaia-shim/media'; os.makedirs(d,exist_ok=True); l=[]
    for p,n,t in items:
        shutil.copy(p,f'{d}/{os.path.basename(p)}'); l.append(dict(name=n,url='/gaia-shim/media/'+os.path.basename(p),size=os.path.getsize(p),type=t))
    json.dump(l,open(f'{OUT}/{app}/gaia-shim/files.json','w'))
W=SRC+'/wallpaper/resources/'
media('gallery',[(W+n+'.jpg','DCIM/100MZLLA/'+n+'.jpg','image/jpeg') for n in ('PH_Tree','PH_Shore','PH_Hills','PH_Snail','PH_Towers','PH_Leaves','PH_WhiteFlower','PH_RedMoutains','Illus_Flow1_Purple','FX_Swoosh','PH_Orange','PH_Wheat')])
A=SRC+'/clock/shared/resources/media/alarms/'
media('music',[(A+f,'Music/'+f[3:-5].replace('_',' ').title()+'.opus','audio/ogg') for f in sorted(os.listdir(A)) if f.endswith('.opus')])
for a in EXTRA:
    if a not in ('gallery','music'): open(f'{OUT}/{a}/gaia-shim/files.json','w').write('[]')
shutil.copytree(f'{SRC}/communications/contacts/style/images',f'{OUT}/communications/contacts/contacts/style/images')
os.makedirs(OUT+'/homescreen/gaia-manifest',exist_ok=True)
for g in [g for g in LISTED if g!='calculator']:
    m=json.load(open(f'{SRC}/{g}/manifest.webapp')); m['locales']={k:v for k,v in m.get('locales',{}).items() if k=='en-US'}
    json.dump(m,open(f'{OUT}/homescreen/gaia-manifest/{g}.json','w'))
m=dict(name='Calculator',launch_path='/index.html',icons={'189':'/icon.png'},locales={}); json.dump(m,open(f'{OUT}/homescreen/gaia-manifest/calculator.json','w'))
c=f'{OUT}/calculator'; shutil.copytree(HERE+'/calculator',c); os.makedirs(c+'/gaia-shim'); shutil.copy(HERE+'/shim.js',c+'/gaia-shim/'); open(c+'/gaia-shim/fixes.css','w').write(fonts); shutil.copytree(HERE+'/fonts',c+'/gaia-shim/fonts')
print('web assets:',sum(len(f) for _,_,f in os.walk(OUT)),'files')
