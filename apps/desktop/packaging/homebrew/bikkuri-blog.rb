cask "bikkuri-blog" do
  version "@VERSION@"
  sha256 "@SHA256@"

  url "https://github.com/moshi2dev/bikkuri.blog/releases/download/desktop-v#{version}/@FILE@"
  name "bikkuri.blog"
  desc "Generative UI blog client for Nostr"
  homepage "https://github.com/moshi2dev/bikkuri.blog"

  depends_on arch: :arm64

  app "bikkuri.blog.app"

  caveats <<~EOS
    bikkuri.blog is not signed. If macOS refuses to open it, run:
      xattr -dr com.apple.quarantine "#{appdir}/bikkuri.blog.app"
  EOS
end
