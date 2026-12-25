import fs from 'fs';
import path from 'path';

const androidRoot = path.resolve('android');
const manifestPath = path.join(androidRoot, 'app', 'src', 'main', 'AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.error('AndroidManifest.xml introuvable:', manifestPath);
  process.exit(1);
}

// 1. Patch AndroidManifest.xml: microphone permissions + forced landscape orientation
let manifest = fs.readFileSync(manifestPath, 'utf8');

const requiredPermissions = [
  'android.permission.INTERNET',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
];

for (const perm of requiredPermissions) {
  if (!manifest.includes(perm)) {
    manifest = manifest.replace(
      '<application',
      `    <uses-permission android:name="${perm}" />\n\n    <application`
    );
  }
}

// Force sensorLandscape on MainActivity so KlaSynth always opens in landscape mode
if (!manifest.includes('android:screenOrientation=')) {
  manifest = manifest.replace(
    /(<activity[\s\S]*?android:name="[^"]*MainActivity")/,
    '$1\n            android:screenOrientation="sensorLandscape"'
  );
}

fs.writeFileSync(manifestPath, manifest, 'utf8');
console.log('AndroidManifest.xml mis à jour (paysage + permissions micro).');

// 2. Replace default Capacitor launcher icons with real KlaSynth icon PNGs
const resDir = path.join(androidRoot, 'app', 'src', 'main', 'res');
const icon512 = path.resolve('public', 'pwa-512x512.png');
const icon192 = path.resolve('public', 'pwa-192x192.png');

if (fs.existsSync(icon512) && fs.existsSync(icon192)) {
  // Remove adaptive XML icon wrappers so Android uses our crisp KlaSynth PNG icons cleanly
  const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  if (fs.existsSync(anydpiDir)) {
    fs.rmSync(anydpiDir, { recursive: true, force: true });
  }

  const mipmapDirs = [
    { dir: 'mipmap-mdpi', src: icon192 },
    { dir: 'mipmap-hdpi', src: icon192 },
    { dir: 'mipmap-xhdpi', src: icon192 },
    { dir: 'mipmap-xxhdpi', src: icon512 },
    { dir: 'mipmap-xxxhdpi', src: icon512 },
  ];

  for (const { dir, src } of mipmapDirs) {
    const targetDir = path.join(resDir, dir);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.copyFileSync(src, path.join(targetDir, 'ic_launcher.png'));
    fs.copyFileSync(src, path.join(targetDir, 'ic_launcher_round.png'));
    fs.copyFileSync(src, path.join(targetDir, 'ic_launcher_foreground.png'));
  }
  console.log('Icônes KlaSynth installées dans tous les dossiers mipmap Android.');
}

// 3. Patch MainActivity.java to enable immersive full-screen mode on Android
const mainActivityPath = path.join(
  androidRoot,
  'app',
  'src',
  'main',
  'java',
  'com',
  'klasynth',
  'app',
  'MainActivity.java'
);

if (fs.existsSync(mainActivityPath)) {
  const customMainActivity = `package com.klasynth.app;

import android.os.Bundle;
import android.view.View;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        hideSystemUI();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemUI();
        }
    }

    private void hideSystemUI() {
        View decorView = getWindow().getDecorView();
        decorView.setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN
        );
    }
}
`;
  fs.writeFileSync(mainActivityPath, customMainActivity, 'utf8');
  console.log('MainActivity.java configuré en plein écran immersif.');
}
