import os, re, shutil, glob
root='mobile/android/app/src/main'
# sprites -> drawable
os.makedirs(f'{root}/res/drawable',exist_ok=True)
for cat in ('carol','mina'):
 for f in glob.glob(f'assets/{cat}/*.png'):
  shutil.copy(f,f'{root}/res/drawable/{cat}_{os.path.basename(f)}')
# overlay service
pkg=f'{root}/java/com/carolandmina/deskpets'; os.makedirs(pkg,exist_ok=True)
shutil.copy('mobile/android-overlay/OverlayService.kt',f'{pkg}/OverlayService.kt')
# manifest
m=open(f'{root}/AndroidManifest.xml').read()
if 'SYSTEM_ALERT_WINDOW' not in m:
 m=m.replace('<application','<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />\n    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />\n    <application',1)
 m=m.replace('</application>','<service android:name=".OverlayService" android:exported="false" />\n    </application>',1)
 open(f'{root}/AndroidManifest.xml','w').write(m)
# MainActivity: start overlay / request permission
for f in glob.glob(f'{pkg}/MainActivity.*'):
 s=open(f).read()
 if 'OverlayService' not in s and f.endswith('.java'):
  s=s.replace('import com.getcapacitor.BridgeActivity;',
   'import com.getcapacitor.BridgeActivity;\nimport android.content.Intent;\nimport android.net.Uri;\nimport android.os.Build;\nimport android.provider.Settings;')
  s=s.replace('super.onCreate(savedInstanceState);',
   '''super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) {
            startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + getPackageName())));
        } else {
            startService(new Intent(this, OverlayService.class));
        }''')
  open(f,'w').write(s)
print('integrated')
