const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

/**
 * Gives the calendar widget a sample picture for the phone's widget list, which expo-widgets can't
 * do yet. List it before expo-widgets in app.json: plugins listed first write their files last.
 */
module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    (config) => {
      const { projectRoot, platformProjectRoot } = config.modRequest;
      const res = path.join(platformProjectRoot, 'app/src/main/res');
      const folder = path.join(res, 'xml');
      const infos = fs.readdirSync(folder).filter((f) => fs.readFileSync(path.join(folder, f), 'utf8').includes('<appwidget-provider'));
      if (infos.length !== 1) throw new Error(`Expected one widget to give a preview, found ${infos.length}`);

      const drawables = path.join(res, 'drawable-nodpi');
      fs.mkdirSync(drawables, { recursive: true });
      fs.copyFileSync(path.join(projectRoot, 'assets/images/widget-preview.webp'), path.join(drawables, 'widget_preview.webp'));

      const file = path.join(folder, infos[0]);
      const xml = fs.readFileSync(file, 'utf8').replace(/\s+android:previewImage="[^"]*"/, '');
      fs.writeFileSync(
        file,
        xml.replace('android:initialLayout=', 'android:previewImage="@drawable/widget_preview"\n  android:initialLayout='),
      );
      return config;
    },
  ]);
