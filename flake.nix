{
  description = "A keyboard-driven YouTube app for Chromium";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs =
    { nixpkgs, ... }:
    let
      pkgs = nixpkgs.legacyPackages.x86_64-linux;

      # Chromium derives an unpacked extension's ID from its path without this public key, so each
      # update would lose the API key and play records
      key = "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAn9HubSv2qvhBf3olJEoLb+Zqoc/od+db4sJsWQfqNyFNnNa9QVnRweqQGaa8474Z0/GqVxRXimPN3sNcRcuvysVuMyA6vxdfGBZbNe+Mr/en2y1TYj/CHdSx20pzJC6nXiPNDPjdBtqI6Ky+wM3AyseMui9iH+jHGHVULoLvJO8zJLJI3qzoZd/F8H6QY7t28KA9QK6Dl5x6XVPMMe6TT//yQ1xHIav9ymuBG80zT+5H228/yl9qyyqx4YDQALNheTuVZjByMxv6nfjXcqgjTAkxVtWocg83NXDlCejt/rLSbvsI9DuOW3u0xbt2pAJrpyd647gQELgEXdcYZzPWFwIDAQAB";
    in
    {
      # The unpacked extension, for Chromium's --load-extension
      packages.x86_64-linux.default = pkgs.runCommand "telly" { nativeBuildInputs = [ pkgs.jq ]; } ''
        cp -r --no-preserve=mode ${./extension} $out

        # Chromium keeps running its cached copy of a service worker until the file name changes
        worker=config-$(basename $out).js
        mv $out/config.js $out/$worker
        jq --arg key "${key}" --arg worker "$worker" '.key = $key | .background.service_worker = $worker' \
          ${./extension/manifest.json} > $out/manifest.json
      '';
    };
}
