"""Fill the course writeup template with the resume-builder deck.

Keeps each template slide's title and page-number shapes (and its styling:
Arial, purple titles, orange labels, grey body), and rebuilds the rest of the
slide body from SLIDES below.

Usage: python docs/slides/build.py TEMPLATE.pptx OUT.pptx SHA

SHA is the commit the slides describe. Slide 2's commit and diff numbers are
computed from git at that commit, and every [[path]] or [[#commit]] in the text
becomes a GitHub link pinned to it. Render the PDF with render.ps1 (PowerPoint).
"""
import math
import os
import subprocess
import re
import shutil
import sys
import zipfile
from xml.sax.saxutils import escape

EMU = 914400  # per inch
PURPLE, ORANGE, BODY, DARK = "543D76", "AF4D00", "5F5966", "24212A"
OURS_FILL, OURS_LINE = "EFEAF5", "543D76"
REUSED_FILL, REUSED_LINE = "F1F0F2", "9A95A0"
REPO_URL = "https://github.com/YJustin1/resume-builder"
REPO_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SHA = None      # full commit id, set in main()
LINKS = []      # (rId, url) for the slide being built


def git(*args):
    return subprocess.check_output(["git", "-C", REPO_DIR, *args], text=True).strip()


def link(target):
    """[[path]] -> blob/tree at SHA; [[#abc1234]] -> that commit. Returns (text, rId)."""
    if target.startswith("#"):
        text = target[1:]
        url = f"{REPO_URL}/commit/{git('rev-parse', text + '^{commit}')}"
    else:
        text = target
        kind = "tree" if target.endswith("/") else "blob"
        # A cited file must exist at the described commit (git ls-files --error-unmatch).
        git("ls-tree", "--name-only", SHA, "--", target.rstrip("/")) or sys.exit(f"not in {SHA}: {target}")
        url = f"{REPO_URL}/{kind}/{SHA}/{target.rstrip('/')}"
    rid = f"rIdLink{len(LINKS) + 1}"
    LINKS.append((rid, url))
    return text, rid

_id = [100]


def nid():
    _id[0] += 1
    return _id[0]


def runs_xml(text, size, color, bold=False):
    """`code` -> Courier New, **x** -> bold, [[path]] / [[#sha]] -> link. Returns <a:r> elements."""
    out = []
    for part in re.split(r"(\[\[[^\]]+\]\]|`[^`]+`|\*\*[^*]+\*\*)", text):
        if not part:
            continue
        b, face, hl = bold, "Arial", ""
        if part.startswith("[["):
            target = part[2:-2]
            part, rid = link(target)
            face = "Arial" if target.startswith("#") else "Courier New"
            hl = f'<a:hlinkClick r:id="{rid}"/>'
        elif part.startswith("`"):
            part, face = part[1:-1], "Courier New"
        elif part.startswith("**"):
            part, b = part[2:-2], True
        out.append(
            f'<a:r><a:rPr lang="en-US" sz="{size}" b="{1 if b else 0}" dirty="0">'
            f'<a:solidFill><a:srgbClr val="{color}"/></a:solidFill>'
            f'<a:latin typeface="{face}"/><a:ea typeface="{face}"/><a:cs typeface="{face}"/>'
            f'<a:sym typeface="{face}"/>{hl}</a:rPr><a:t>{escape(part)}</a:t></a:r>'
        )
    return "".join(out)


def para(text, size, color, bold=False, align="l", after=0, bullet=False):
    if bullet:
        ppr = (f'<a:pPr marL="228600" indent="-228600" algn="{align}"><a:spcBef><a:spcPts val="0"/></a:spcBef>'
               f'<a:spcAft><a:spcPts val="{after}"/></a:spcAft>'
               f'<a:buClr><a:srgbClr val="{ORANGE}"/></a:buClr><a:buSzPct val="100000"/>'
               f'<a:buFont typeface="Arial"/><a:buChar char="&#8226;"/></a:pPr>')
    else:
        ppr = (f'<a:pPr marL="0" indent="0" algn="{align}"><a:spcBef><a:spcPts val="0"/></a:spcBef>'
               f'<a:spcAft><a:spcPts val="{after}"/></a:spcAft><a:buNone/></a:pPr>')
    return f"<a:p>{ppr}{runs_xml(text, size, color, bold)}</a:p>"


def textbox(x, y, w, h, paras_xml, name="Text", anchor="t", inset=True):
    ins = 'lIns="91425" rIns="91425" tIns="45700" bIns="45700"' if inset else 'lIns="45720" rIns="45720" tIns="27432" bIns="27432"'
    i = nid()
    return (
        f'<p:sp><p:nvSpPr><p:cNvPr id="{i}" name="{name} {i}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>'
        f'<p:spPr><a:xfrm><a:off x="{x}" y="{y}"/><a:ext cx="{w}" cy="{h}"/></a:xfrm>'
        f'<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr>'
        f'<p:txBody><a:bodyPr wrap="square" {ins} anchor="{anchor}" anchorCtr="0" spcFirstLastPara="1">'
        f'<a:noAutofit/></a:bodyPr><a:lstStyle/>{paras_xml}</p:txBody></p:sp>'
    )


def box(x, y, w, h, fill, line, paras_xml, name="Box"):
    i = nid()
    return (
        f'<p:sp><p:nvSpPr><p:cNvPr id="{i}" name="{name} {i}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>'
        f'<p:spPr><a:xfrm><a:off x="{x}" y="{y}"/><a:ext cx="{w}" cy="{h}"/></a:xfrm>'
        f'<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 10000"/></a:avLst></a:prstGeom>'
        f'<a:solidFill><a:srgbClr val="{fill}"/></a:solidFill>'
        f'<a:ln w="12700"><a:solidFill><a:srgbClr val="{line}"/></a:solidFill></a:ln></p:spPr>'
        f'<p:txBody><a:bodyPr wrap="square" lIns="64008" rIns="64008" tIns="45720" bIns="45720" anchor="ctr" anchorCtr="0">'
        f'<a:noAutofit/></a:bodyPr><a:lstStyle/>{paras_xml}</p:txBody></p:sp>'
    )


def arrow(x1, y, x2, color=REUSED_LINE):
    i = nid()
    return (
        f'<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="{i}" name="Arrow {i}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr>'
        f'<p:spPr><a:xfrm><a:off x="{x1}" y="{y}"/><a:ext cx="{x2 - x1}" cy="0"/></a:xfrm>'
        f'<a:prstGeom prst="straightConnector1"><a:avLst/></a:prstGeom>'
        f'<a:ln w="19050"><a:solidFill><a:srgbClr val="{color}"/></a:solidFill><a:tailEnd type="triangle"/></a:ln>'
        f'</p:spPr></p:cxnSp>'
    )


def table(x, y, col_w, rows, row_h, size=1400):
    """rows[0] is the header. Plain table: header tinted, thin grey rules."""
    i = nid()
    grid = "".join(f'<a:gridCol w="{w}"/>' for w in col_w)
    trs = []
    for r, row in enumerate(rows):
        cells = []
        for c, val in enumerate(row):
            hdr = r == 0
            color = PURPLE if hdr else (DARK if c else BODY)
            fill = f'<a:solidFill><a:srgbClr val="{OURS_FILL}"/></a:solidFill>' if hdr else "<a:noFill/>"
            algn = "l" if c == 0 else "ctr"
            rule = f'<a:ln w="9525"><a:solidFill><a:srgbClr val="D9D6DC"/></a:solidFill></a:ln>'
            border = rule.replace("a:ln", "a:lnB")
            cells.append(
                f'<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>{para(val, size, color, bold=hdr or (r == 2 and c > 0), align=algn)}</a:txBody>'
                f'<a:tcPr marL="91440" marR="91440" marT="45720" marB="45720" anchor="ctr">'
                f'<a:lnL w="0"><a:noFill/></a:lnL><a:lnR w="0"><a:noFill/></a:lnR><a:lnT w="0"><a:noFill/></a:lnT>{border}{fill}</a:tcPr></a:tc>'
            )
        trs.append(f'<a:tr h="{row_h}">{"".join(cells)}</a:tr>')
    w = sum(col_w)
    return (
        f'<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="{i}" name="Table {i}"/><p:cNvGraphicFramePr>'
        f'<a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>'
        f'<p:xfrm><a:off x="{x}" y="{y}"/><a:ext cx="{w}" cy="{row_h * len(rows)}"/></p:xfrm>'
        f'<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">'
        f'<a:tbl><a:tblPr firstRow="1"/><a:tblGrid>{grid}</a:tblGrid>{"".join(trs)}</a:tbl>'
        f'</a:graphicData></a:graphic></p:graphicFrame>'
    )


# ---- layout helpers -------------------------------------------------------
X0 = 609600
FULL_W = 10810875
LABEL_SZ, BODY_SZ = 1800, 1500
LINE_H = int(BODY_SZ / 100 / 72 * EMU * 1.2)  # one body line, EMU


def est_lines(text, width_emu, size=BODY_SZ):
    chars = (width_emu / EMU * 72 - 30) / (size / 100 * 0.47)
    mono = sum(len(m) for m in re.findall(r"`([^`]+)`", text) + re.findall(r"\[\[([^#\]][^\]]*)\]\]", text))
    plain = re.sub(r"[`*\[\]#]", "", text)
    return max(1, math.ceil((len(plain) + 0.3 * mono) / chars))


def section(x, y, w, label, paras, size=BODY_SZ, bullets=True):
    """Label + body; returns (xml, next_y)."""
    lab_h = 330000
    xml = textbox(x, y, w, lab_h, para(label, LABEL_SZ, ORANGE, bold=True), "Label")
    lines = sum(est_lines(p, w, size) for p in paras)
    gap = 60000
    body_h = lines * int(size / 100 / 72 * EMU * 1.2) + gap * (len(paras) - 1) + 120000
    body = "".join(para(p, size, BODY, after=300, bullet=bullets and len(paras) > 1) for p in paras)
    xml += textbox(x, y + lab_h, w, body_h, body, "Body")
    return xml, y + lab_h + body_h


def stack(sections, y=1330000, spacing=150000, x=X0, w=FULL_W):
    xml = ""
    for label, paras in sections:
        s, y = section(x, y, w, label, paras)
        xml += s
        y += spacing
    return xml, y


# ---- slide content ---------------------------------------------------------
def slide1():
    xml = textbox(X0, 1285875, FULL_W, 420000, para("What we built", 2400, ORANGE, bold=True), "Label")
    xml += textbox(X0, 1720000, FULL_W, 900000, para(
        "One library of experiences, accomplishments and wording variants. Each role-specific resume is a saved "
        "selection that **references** the library, so fixing a shared bullet fixes every resume that uses it. "
        "For students and job applicants who tailor a resume for each role.", 1900, DARK), "Body")
    s, y = section(X0, 2760000, FULL_W, "Why I wanted to make it", [
        "Tailoring a resume per application meant re-dressing the same experience: copying bullets between files, "
        "rewording them, and losing track of which copy said what. I wanted resumes to be building blocks: "
        "swap a block in or out, never retype it."], bullets=False)
    xml += s
    s, y = section(X0, y + 60000, FULL_W, "The demo", [
        "Seed known data, then build two resumes from the same records.",
        "Correct one shared wording: the app names the resumes it will change first, and both exports update.",
        "Delete a wording a resume still uses: refused, the resumes listed, nothing changed.",
        "Export a resume that runs past one page: the PDF prints with a page-count warning."])
    xml += s
    xml += textbox(X0, 5900000, FULL_W, 640000,
                   para("Justin Ye (jy24976) · solo project", 1500, BODY) +
                   para(f"github.com/YJustin1/resume-builder   ·   commit [[#{SHA[:7]}]]", 1500, BODY), "Footer")
    return xml


def slide2():
    col_w, gap = 5143500, 581025
    x2 = X0 + col_w + gap
    commits = git("rev-list", "--count", f"start..{SHA}")
    stat = git("diff", "--shortstat", f"start..{SHA}", "--", ".", ":!experiments", ":!references")
    files = re.search(r"(\d+) files? changed", stat).group(1)
    added = int(re.search(r"(\d+) insertion", stat).group(1))
    a, ya = section(X0, 1250000, col_w, "Starting point", [
        "The JSON Resume one-file-per-resume workflow, tagged `start` ([[#460c3c8]]): no application code.",
        "Reused: `@jsonresume/schema` 1.11.0, `resumed` 7.1.0, Even theme 0.27.0 (starting point only), "
        "Puppeteer 25.18.1 + Chrome, pdf.js 6.5.438. Versions and licences in [[THIRD_PARTY.md]]."])
    b, yb = section(x2, 1250000, col_w, "Our changes", [
        f"{commits} commits, {files} files, +{added / 1000:.1f}k lines "
        f"(`git diff --stat start..{SHA[:7]}`, minus experiments/, references/).",
        "Shared library with restricted deletes and impact analysis, assembler, Jake-style theme, "
        "PDF export with page warning, React UI, PDF text oracle.",
        "**Why it matters:** after one shared correction, `check:baseline` finds 1 stale resume at `start` "
        "(fails), 0 here (passes); slide 4."])
    xml = a + b
    y = max(ya, yb) + 200000
    xml += textbox(X0, y, FULL_W, 330000, para("Major components", LABEL_SZ, ORANGE, bold=True), "Label")
    y += 380000
    names = [
        ("React UI", "Library and resume builder", True),
        ("Library + rules", "SQLite · restrict deletes · impact analysis", True),
        ("Assembler", "saved selection → valid JSON Resume", True),
        ("Jake-style theme", "our resumed theme, embedded fonts", True),
        ("resumed · pdf.js", "render, print via Chrome, read text back", False),
    ]
    n, agap = len(names), 300000
    bw = (FULL_W - 91425 * 2 - agap * (n - 1)) // n
    bh = 760000
    bx = X0 + 91425
    for k, (t, sub, ours) in enumerate(names):
        p = para(t, 1300, PURPLE if ours else DARK, bold=True, align="ctr") + para(sub, 1050, BODY, align="ctr")
        xml += box(bx, y, bw, bh, OURS_FILL if ours else REUSED_FILL, OURS_LINE if ours else REUSED_LINE, p,
                   "Component")
        if k < n - 1:
            xml += arrow(bx + bw + 40000, y + bh // 2, bx + bw + agap - 40000)
        bx += bw + agap
    xml += textbox(X0, y + bh + 20000, FULL_W, 280000,
                   para("Purple: built in this project. Grey: reused.", 1050, BODY), "Legend")
    y += bh + 420000
    s, _ = section(X0, y, FULL_W, "Who did what", [
        "Justin Ye: requirements, data model, the deletion rule, approval of every spec change and fixture, final review.",
        "Claude Code (Claude Opus 5.5) wrote the code and tests; OpenAI Codex reviewed every phase independently. "
        "I checked their work with hand-written fixtures, planted faults and the live UI ([[docs/agent-log.md]])."])
    return xml + s


def slide3():
    xml, _ = stack([
        ("Choice and alternative", [
            "**Restrict:** deleting a record any saved resume uses returns `409 RECORD_IN_USE` with the affected "
            "resumes, and changes nothing.",
            "Rejected **cascade** (bullets silently vanish from saved resumes) and **placeholder or substitution** "
            "(the export prints a marker, or wording nobody chose for that resume)."]),
        ("Change", [
            "Asked the agent to enforce it at three layers: delete-impact check in [[src/core/impact.ts]] ([[#16f9bad]]); "
            "`ON DELETE RESTRICT` foreign keys as a backstop ([[#84b5b48]]); 409 with the affected list in the API "
            "and UI ([[#532d5f0]], [[#5ac7a00]])."]),
        ("Evidence and result", [
            "Expected results written by hand before the code ([[fixtures/deletion.expected.json]], "
            "`deletion-more`), run at service level and through HTTP.",
            "Planted fault: `impactOf` treats every wording as unused. 5 of the 42 tests in those two files fail. "
            "Through HTTP the database backstop still refused the delete, but returned a bare 500 with no list. "
            "Restored: 42 of 42 pass."]),
        ("Our response", [
            "Kept as specified. The planted fault showed the constraint alone protects the data but not the user, "
            "so the tested check stays in the application layer. Evidence: [[docs/evidence/planted-fault.txt]]"]),
    ])
    return xml


def slide4():
    xml, y = stack([
        ("Choice and alternative", [
            "A small TypeScript app that **reuses** the JSON Resume schema, `resumed`, Puppeteer and pdf.js.",
            "Rejected **forking jsonresume.org**: 2.4 GB of node_modules, a quickstart that failed until 214 build "
            "tasks ran, and resume variants stored as independent copies: the exact storage we had to replace."]),
        ("Change", [
            "Asked the agent to evaluate the proposal against jsonresume.org and recommend an architecture "
            "([[EVALUATION.md]], SPEC v2, [[#233d98c]]). I reversed its first advice to drop `resumed` after experiment E13; "
            "it stayed the renderer."]),
    ])
    lab = 330000
    xml += textbox(X0, y, FULL_W, lab, para("Evidence and result", LABEL_SZ, ORANGE, bold=True), "Label")
    left_w = 5700000
    xml += textbox(X0, y + lab, left_w, 1000000,
                   para("`npm run check:baseline`: correct one wording shared by two resumes, in each system.", BODY_SZ, BODY, after=300) +
                   para("Rerun inside a checkout of `start`: the same starting-point result.", BODY_SZ, BODY), "Body")
    tx = X0 + left_w + 200000
    xml += table(tx, y + lab + 40000, [1950000, 1500000, 1500000], [
        ["", "Edits needed", "Stale resumes"],
        ["Starting point", "2", "1"],
        ["This app", "1", "0"],
    ], 300000, 1300)
    y += lab + 1250000
    s, _ = section(X0, y, FULL_W, "Our response", [
        "Accepted. Swapping Even for our own theme later (D23) changed `src/render`, not the library or assembler. "
        "Evidence: [[docs/evidence/baseline.txt]]"], bullets=False)
    return xml + s


def slide5():
    xml, _ = stack([
        ("Symptom", [
            "Offline export of the Security fixture succeeded, but the text check reported "
            "“Documented access review findings for the team.” missing, plus all 48 overflow bullets. "
            "The same check passed on the online export."]),
        ("Finding the cause", [
            "Same script passes online: the check and fixtures are fine. Joining text runs as pdf.js emits them "
            "found the bullet; joining with spaces did not: the text is there, the joining is wrong.",
            "Dumping run geometry: offline, Chrome fell back from the Lato web font to a local font that emits "
            "“fi” as its own run, abutting the next (x 337.5 → 337.6), giving “fi ndings”. "
            "Ruled out missing text, reordering and page breaks."]),
        ("Fix", [
            "SPEC §7.3 extraction rule: runs that abut (gap < 1.5 pt) join with no space; expand only the Latin "
            "ligatures U+FB00–FB06. Codex flagged that full NFKC would fold ² into 2 ([[#8aa8c2e]]; extractor [[#ff1dc07]])."]),
        ("Check and result", [
            "All three PDFs pass. A regression test prints the offline Security PDF: it passes with the adjacency "
            "join and fails with the old space join ([[tests/phase3/oracle-self-test.test.ts]])."]),
    ])
    return xml


def slide6():
    xml, _ = stack([
        ("A case we cannot handle", [
            "Open the app in two tabs and edit the same wording in both: the second save silently overwrites the "
            "first. There is no version check, because the app assumes one user in one window."]),
        ("What our checks do not establish", [
            "The PDF checks ran only on Chrome for Testing 157 and Chrome 158 with synthetic fixtures; other Chrome "
            "versions and real resumes are untested.",
            "The full-text goldens were generated from real output and then reviewed by hand, so a mistake already in "
            "that first render could have been approved. They guard against later drift, not against that."]),
        ("Next test or change", [
            "Add a version to each record and require it on save, so a stale tab gets `409` and a reload. "
            "Test: two clients load wording v11 and both save; expect one 200, one 409, and the first edit kept."]),
    ], spacing=250000)
    return xml


SLIDES = {
    1: ("Reusable Resume Builder", slide1,
        "Intended user, why I built it, and the four demo steps. Repository and commit at the bottom."),
    2: ("What we contributed", slide2,
        "Starting point is the tagged JSON Resume workflow; purple boxes are ours, grey is reused."),
    3: ("Decision 1: block deletes of records in use", slide3,
        "Restrict vs cascade vs placeholder; the planted fault shows the check can fail."),
    4: ("Decision 2: reuse packages, don’t fork", slide4,
        "Fork vs selective reuse; the baseline comparison is the before/after check."),
    5: ("Debugging story: the missing “fi”", slide5,
        "Offline font fallback split the fi ligature into its own run; fixed in the extraction rule."),
    6: ("What remains", slide6,
        "Two tabs: last save wins. Next: versioned saves with a 409 test."),
}


def rebuild(slide_xml, title, body_xml):
    tree_start = slide_xml.index("<p:spTree>")
    tree_end = slide_xml.index("</p:spTree>")
    tree = slide_xml[tree_start:tree_end]
    shapes = re.findall(r"<p:sp>.*?</p:sp>", tree, flags=re.S)
    head = tree[: tree.index("<p:sp>")]
    title_sp, num_sp = shapes[0], shapes[1]
    title_sp = re.sub(r"<a:t>[^<]*</a:t>", f"<a:t>{escape(title)}</a:t>", title_sp, count=1)
    return slide_xml[:tree_start] + head + title_sp + num_sp + body_xml + slide_xml[tree_end:]


def set_note(notes_xml, text):
    m = re.search(r'<p:sp>(?:(?!</p:sp>).)*type="body".*?</p:sp>', notes_xml, flags=re.S)
    sp = m.group(0)
    first, last = sp.index("<a:p>"), sp.rindex("</a:p>") + len("</a:p>")
    new_sp = sp[:first] + f'<a:p><a:r><a:rPr lang="en-US"/><a:t>{escape(text)}</a:t></a:r></a:p>' + sp[last:]
    return notes_xml.replace(sp, new_sp)


def add_rels(rels_xml, links):
    extra = "".join(f'<Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
                    f'relationships/hyperlink" Target="{escape(url)}" TargetMode="External"/>' for rid, url in links)
    return rels_xml.replace("</Relationships>", extra + "</Relationships>")


def main(src, dst, sha):
    global SHA
    SHA = git("rev-parse", sha + "^{commit}")
    bodies, links = {}, {}
    for k, (_, fn, _) in SLIDES.items():
        LINKS.clear()
        bodies[k] = fn()
        links[k] = list(LINKS)
    shutil.copy(src, dst + ".tmp")
    zin = zipfile.ZipFile(dst + ".tmp")
    zout = zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED)
    for item in zin.infolist():
        data = zin.read(item.filename)
        m = re.fullmatch(r"ppt/slides/slide(\d+)\.xml", item.filename)
        n = re.fullmatch(r"ppt/notesSlides/notesSlide(\d+)\.xml", item.filename)
        r = re.fullmatch(r"ppt/slides/_rels/slide(\d+)\.xml\.rels", item.filename)
        if m and int(m.group(1)) in SLIDES:
            title = SLIDES[int(m.group(1))][0]
            data = rebuild(data.decode(), title, bodies[int(m.group(1))]).encode()
        elif r and int(r.group(1)) in SLIDES:
            data = add_rels(data.decode(), links[int(r.group(1))]).encode()
        elif n and int(n.group(1)) in SLIDES:
            data = set_note(data.decode(), SLIDES[int(n.group(1))][2]).encode()
        zout.writestr(item, data)
    zout.close()
    zin.close()
    os.remove(dst + ".tmp")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], sys.argv[3])
