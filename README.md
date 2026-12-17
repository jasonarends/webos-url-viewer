# URL Viewer

URL Viewer shows one web page full screen on an LG webOS TV. Home Assistant, or any other automation, launches it with a URL. Any remote key, or a Magic Remote click, closes it.

URL Viewer knows nothing about Home Assistant. It shows whatever page you point it at, so you build the pages elsewhere.

- Shows any `http` or `https` page that allows framing.
- Closes after a set time, and can return to the app that was on screen before.
- Shows a plain error screen instead of LG's error page when a page fails to load.

## Requirements

- An LG webOS TV with [Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel), or developer mode, to install the app. The app doesn't need root to run.

Tested on an LG C2 (OLED65C2PUA) with webOS 25 (firmware 10.3.1) on 2026-12-17. Other models and webOS versions aren't tested.

## Install

The app isn't in the default Homebrew Channel catalog. A Homebrew Channel repository index is coming at `https://jasonarends.github.io/webos-apps/apps.json`. It's tracked in [jasonarends/webos-apps#1](https://github.com/jasonarends/webos-apps/issues/1). Until it's live, install the `.ipk` file yourself.

To install the `.ipk` manually:

1. Download `com.jasonarends.urlviewer_VERSION_all.ipk` from [GitHub Releases](https://github.com/jasonarends/webos-url-viewer/releases). Check it against `SHA256SUMS` from the same release.
1. Install the file with one of these methods:

   - From a computer with the webOS CLI, where `TV` is your TV's device name:

     ```sh
     ares-install --device TV com.jasonarends.urlviewer_VERSION_all.ipk
     ```

   - Over root SSH, copy the file to the TV as `/tmp/urlviewer.ipk`, then run:

     ```sh
     luna-send -n 1 luna://com.webos.appInstallService/dev/install '{"id":"com.jasonarends.urlviewer","ipkUrl":"/tmp/urlviewer.ipk","subscribe":true}'
     ```

To update, install the new `.ipk` the same way.

## Launch parameters

The app ID is `com.jasonarends.urlviewer`. It takes these launch parameters:

| Parameter | Required | What it does |
|---|---|---|
| `url` | Yes | The `http` or `https` page to show. |
| `close_after` | No | Closes the app after this many seconds, from 1 to 86400. |
| `return_app` | No | The webOS app ID to open when the viewer closes, such as `com.webos.app.livetv`. |

The TV can pass the parameters as an object or as a JSON string.

Launching the app while it's open replaces the page and restarts the timer.

### Why `return_app` exists

On webOS 25, an app that closes itself always lands on the Home screen. The back action shows an "exit the app?" dialog instead of returning. So the caller names the app to go back to. Without `return_app`, closing goes to Home.

## Launch from Home Assistant

To launch the viewer, use the `webostv.command` action from the [LG webOS TV integration](https://www.home-assistant.io/integrations/webostv/) with the command `system.launcher/launch`:

```yaml
action: webostv.command
data:
  entity_id: media_player.living_room_tv
  command: system.launcher/launch
  payload:
    id: com.jasonarends.urlviewer
    params:
      url: http://example.lan/dashboard
      close_after: 600
      return_app: com.webos.app.livetv
```

To read the app that's on screen now, so you can pass it as `return_app`, call `webostv.command` with the command `com.webos.applicationManager/getForegroundAppInfo` and a `response_variable`. The response includes `appId`.

### Use the blueprint

The script blueprint `show_url_on_webos_tv.yaml` does this for you. It has the inputs **TV** and **Minutes to show**, and the fields `url` and `minutes`. When you run the script, it:

1. Turns the TV on if it's off. The TV entity must support turn on, through the LG webOS TV integration's turn-on trigger or Wake on LAN.
1. Remembers the app that's on screen and passes it as `return_app`.
1. Shows the page. If the TV was already on, the page closes after the set minutes.
1. If the script turned the TV on, it turns the TV off after the set minutes, but only if the viewer is still in front. A value of 0 minutes shows the page until a key is pressed and never turns the TV off.

Tested: the path where the TV is already on. The path where the script turns the TV on and off again isn't tested yet.

To import the blueprint, select this button, or use **Settings** > **Automations & scenes** > **Blueprints** > **Import blueprint**:

[![Open your Home Assistant instance and import the blueprint.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2Fjasonarends%2Fwebos-url-viewer%2Fblob%2Fmain%2Fblueprints%2Fscript%2Fjasonarends%2Fshow_url_on_webos_tv.yaml)

## Pages you can show

URL Viewer shows the page in an iframe. A site that sends an `X-Frame-Options` header or a Content-Security-Policy `frame-ancestors` rule can't be shown, because the TV enforces it. Tested with github.com, which fails with error -27.

Pages with no background of their own render on white once they load. While a page loads, the screen is black.

### Show a Home Assistant dashboard

By default, Home Assistant sends `X-Frame-Options: SAMEORIGIN`, so the TV refuses to show a dashboard. To allow framing, add this to `configuration.yaml`, and then restart Home Assistant:

```yaml
http:
  use_x_frame_options: false
```

This turns off Home Assistant's clickjacking protection for every page it serves. Make this change only if you understand that trade-off. See the [HTTP integration docs](https://www.home-assistant.io/integrations/http/).

A dashboard also needs a way to sign in without typing on the TV. See Home Assistant's [authentication providers](https://www.home-assistant.io/docs/authentication/providers/), such as the `trusted_networks` provider, or sign in with a dedicated user.

## Errors

If a launch fails, the app shows "Can't show this page" with a plain reason, and closes after 60 seconds. This happens for:

- Missing or invalid launch parameters.
- A page that doesn't load within 30 seconds.
- A connection failure.
- A site that refuses framing.

The app asks the TV's web app manager to report load errors as events (`setLoadErrorPolicy("event")`), so LG's own full-app error page doesn't take over.

## Development

- To run the tests, run `npm test`. It uses `node --test`.
- To build the `.ipk`, run `tools/package.sh dist`. It needs `ar`, `tar`, and ImageMagick `convert` with SVG (rsvg) support.
- To release, push a tag such as `vX.Y.Z` on `main`. The tag must match the `appinfo.json` version. The Release workflow runs the tests, builds the `.ipk`, and attaches it and `SHA256SUMS` to a GitHub release.

## Related

[Glasshouse](https://github.com/rorygallagher2024/glasshouse) is a much larger toolkit for rooted TVs, with Home Assistant notifications, cameras, and its own launcher. It doesn't show arbitrary URLs full screen.

## License

MIT. See `LICENSE`.
