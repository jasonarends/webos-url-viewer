# URL Viewer

URL Viewer shows one web page full screen on an LG webOS TV. Home Assistant, or any other automation, launches it with a URL. Any remote key, or a Magic Remote click, closes it.

URL Viewer knows nothing about Home Assistant. It shows whatever page you point it at, so you build the pages elsewhere.

- Shows any `http` or `https` page that allows framing, after the TV's owner approves the site.
- Closes after a set time, and can return to the app that was on screen before.
- Shows a plain error screen instead of LG's error page when a page fails to load.

## Requirements

- An LG webOS TV with [Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel), or developer mode, to install the app. The app doesn't need root to run.

Tested on an LG C2 (OLED65C2PUA) with webOS 25 (firmware 10.3.1) on 2026-12-17. Other models and webOS versions aren't tested.

## Security model

On webOS, every page shown inside a web app, including a page in a frame, can use the webOS service bridge. The `exec` service in Homebrew Channel runs any command as root for any app or page on the TV that calls it. So any page this app shows can run commands as root on your TV. This is true of any homebrew app that shows web pages. A related upstream proposal to narrow Homebrew Channel's privileges is [webosbrew/webos-homebrew-channel#297](https://github.com/webosbrew/webos-homebrew-channel/issues/297).

Because of that, the app shows only sites that the TV's owner approved:

- The first time someone sends a site (scheme, host, and port), the TV asks **Show pages from this site?** with the buttons **Don't allow** (the default) and **Allow**. Nothing loads from the site until someone chooses **Allow**. The prompt closes by itself after a minute.
- An approved page can't send the frame to another site. The app blocks the attempt and shows an error.

Approving a site also trusts:

- Anything the site embeds in its own frames, such as a Home Assistant iframe or webpage card, and scripts it loads from other sites.
- The network path to the site. Prefer HTTPS. The prompt warns you when a site uses plain `http`.

Anyone who can control the TV with remote buttons, including Home Assistant's webOS integration, can also press **Allow**. The prompt protects against untrusted addresses, not against someone who already controls the TV.

### Review approved sites

To list approved sites, open URL Viewer from the launcher without a `url`. To remove a site, select it and press **OK**. Press **Back** to close the screen.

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
| `close_after` | No | Closes the app after this many seconds. Must be a whole number from 1 to 86400. |
| `return_app` | No | The webOS app ID to open when the viewer closes, such as `com.webos.app.livetv`. If a later launch omits it, the app keeps the earlier value. |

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

The script blueprint `show_url_on_webos_tv.yaml` does this for you. It has the inputs **TV** and **Default minutes** (1 to 120, default 10), and the fields `url` and **Minutes** (1 to 120). When you run the script, it:

1. Stops with an error if the TV is off. The script doesn't turn the TV on or off.
1. Remembers the app that's on screen and passes it as `return_app`.
1. Shows the page, and closes it after **Minutes**, or after **Default minutes** if you leave the field empty.

On an OLED TV, keep the times short for still pages. A static image left on screen can burn in.

The first time a site is shown, someone at the TV must allow it. See [Security model](#security-model).

To import the blueprint, select this button, or use **Settings** > **Automations & scenes** > **Blueprints** > **Import blueprint**:

[![Open your Home Assistant instance and import the blueprint.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2Fjasonarends%2Fwebos-url-viewer%2Fblob%2Fmain%2Fblueprints%2Fscript%2Fjasonarends%2Fshow_url_on_webos_tv.yaml)

## Pages you can show

URL Viewer shows the page in an iframe. A site that sends an `X-Frame-Options` header or a Content-Security-Policy `frame-ancestors` rule can't be shown, because the TV enforces it. Tested with github.com, which fails with error -27.

Pages with no background color are shown on white. While a page loads, the screen is black with a dim "Loading…" line.

### Show a Home Assistant dashboard

By default, Home Assistant sends `X-Frame-Options: SAMEORIGIN`, so the TV refuses to show a dashboard. To allow framing, add this to `configuration.yaml`, and then restart Home Assistant:

```yaml
http:
  use_x_frame_options: false
```

The recommended setup is a reverse proxy that removes the `X-Frame-Options` header only for requests from the TV's IP address. Turning the option off instead removes Home Assistant's clickjacking protection for everyone: any website that a signed-in browser in your home visits can then frame Home Assistant, whether or not Home Assistant is exposed to the internet. See the [HTTP integration docs](https://www.home-assistant.io/integrations/http/).

A dashboard also needs a way to sign in without typing on the TV. Sign in once with a dedicated user, or see Home Assistant's [authentication providers](https://www.home-assistant.io/docs/authentication/providers/). Don't use the `trusted_networks` provider to let the TV in without a login unless the trusted network is limited to the TV's IP address. The provider skips login for everything on the network it trusts.

## Errors

If a launch fails, the app shows "Can't show this page" with a plain reason. Messages show only the site's host, never the path or query, because those can hold tokens. The error screen closes on any remote button, or by itself after 60 seconds. This happens for:

- Missing or invalid launch parameters.
- A connection failure.
- A site that refuses framing.
- A page that tries to open a site that isn't approved.

The app has no load timeout, because camera MJPEG streams never finish loading.

The app asks the TV's web app manager to report load errors as events (`setLoadErrorPolicy("event")`), so LG's own full-app error page doesn't take over.

## Development

- To run the tests, run `npm test`. It uses `node --test`.
- To build the `.ipk`, run `tools/package.sh dist`. It needs `ar`, `tar`, and ImageMagick `convert` with SVG (rsvg) support.
- To release, push a tag such as `vX.Y.Z` on `main`. The tag must match the `appinfo.json` version. The Release workflow runs the tests, builds the `.ipk`, and attaches it and `SHA256SUMS` to a GitHub release.

## Related

[Glasshouse](https://github.com/rorygallagher2024/glasshouse) is a much larger toolkit for rooted TVs, with Home Assistant notifications, cameras, and its own launcher. It doesn't show arbitrary URLs full screen.

## License

MIT. See `LICENSE`.
