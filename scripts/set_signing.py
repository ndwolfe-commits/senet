"""Sets manual signing on the App target's Release settings only.

Done in the project file rather than on the xcodebuild command line, because
command-line settings also reach the Capacitor packages, which refuse a profile.
Usage: python3 scripts/set_signing.py <team id> <profile name>
"""
import re, sys
team, profile = sys.argv[1], sys.argv[2]
p = "ios/App/App.xcodeproj/project.pbxproj"
s = open(p).read()
blocks = list(re.finditer(r"\t\t[0-9A-F]{24} /\* Release \*/ = \{\n\t\t\tisa = XCBuildConfiguration;.*?\n\t\t\};", s, re.S))
target = [b for b in blocks if "PRODUCT_BUNDLE_IDENTIFIER" in b.group(0)]
assert len(target) == 1, f"expected one App Release block, found {len(target)}"
block = target[0].group(0)
new = re.sub(r"\t\t\t\tCODE_SIGN_STYLE = \w+;\n", "", block)
new = new.replace("\t\t\tbuildSettings = {\n", "\t\t\tbuildSettings = {\n"
    f'\t\t\t\tCODE_SIGN_STYLE = Manual;\n\t\t\t\tDEVELOPMENT_TEAM = {team};\n'
    f'\t\t\t\t"CODE_SIGN_IDENTITY[sdk=iphoneos*]" = "Apple Distribution";\n'
    f'\t\t\t\tPROVISIONING_PROFILE_SPECIFIER = "{profile}";\n', 1)
open(p, "w").write(s.replace(block, new))
print("Manual signing set on the App target (Release).")
