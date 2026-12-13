"""Review-only comparison; never changes a published snapshot."""
import json, re, runpy, collections
from pathlib import Path
from docx import Document

ns=runpy.run_path("scripts/ingest-official-fiscal-data.py")
old=json.loads(Path("data/federal/official-snapshot-2026-09-08.json").read_text())
original=ns["mdic_kind"]
ns["parse_mdic"].__globals__["mdic_kind"]=lambda s: "LETEC_PLUS" if s.startswith("Anexo XI ") else original(s)
mdic,sheets=ns["parse_mdic"](Path("/tmp/review/mdic.xlsx"))
assert all(s["kind"]!="UNKNOWN" for s in sheets), "Unrecognized MDIC sheet"
doc=Document("/tmp/review/tipi.docx")
ipi=[]; unresolved=[]; table_count=0
for ti,t in enumerate(doc.tables):
    if len(t.columns)!=3 or not t.rows: continue
    header=[ns["norm"](c.text) for c in t.rows[0].cells]
    if header[0]!="ncm" or not any("aliquota" in x for x in header): continue
    table_count+=1; current=None
    for ri,row in enumerate(t.rows[1:],2):
        code,desc,raw=[c.text.strip() for c in row.cells]
        explicit=re.fullmatch(r"\d{4}\.\d{2}\.\d{2}",code)
        ex=re.match(r"^\s*Ex\s+(\d{1,3})(?:\s|[-–—:]|$)", code or desc,re.I)
        if explicit: current=ns["normalize_ncm"](code)
        elif code and not ex: current=None
        rate=ns["parse_rate"](raw)
        # TIPI (unlike II) contains legally published rates above 100%.
        # Preserve these in the review candidate; do not imply runtime support.
        if rate is None and re.fullmatch(r"\d+(?:[,.]\d+)?",raw):
            rate=float(raw.replace(",","."))
        treatment="NT" if ns["norm"](raw) in {"nt","naotributado"} else "RATE"
        if treatment=="NT": rate=0.0
        if not raw: continue
        if rate is None or not current or (not explicit and not ex):
            unresolved.append([ti,ri,code,desc[:120],raw]); continue
        ipi.append({"tax":"IPI","kind":"TIPI","ncm":current,"rate":rate,"taxTreatment":treatment,"exCode":ex.group(1).zfill(3) if ex else None,"description":desc,"table":ti,"row":ri})
print("MDIC_RECORDS",len(mdic),"LETEC_PLUS",sum(x["kind"]=="LETEC_PLUS" for x in mdic))
print("TIPI_TABLES",table_count,"TIPI_RECORDS",len(ipi),"UNRESOLVED",len(unresolved))
print("IPI_ABOVE_100",[(x["ncm"],x["exCode"],x["rate"]) for x in ipi if x["rate"]>100])
assert not unresolved, "Unresolved taxable TIPI rows; review blocked"
for x in unresolved[:25]: print("TIPI_REVIEW",x)
def normalized_ex(value):
    raw=str(value or "").strip()
    match=re.fullmatch(r"(?:Ex\s*)?(\d{1,3})",raw,re.I)
    return match.group(1).zfill(3) if match else raw

def key(x):
    return (x["tax"],x.get("ncm",x.get("ncmPrefix")),x["kind"],normalized_ex(x.get("exCode")),x.get("validFrom") or "",x.get("validTo") or "",str(x.get("quota") or ""),x.get("quotaUnit") or "",round(x["rate"],8) if isinstance(x.get("rate"),(float,int)) else None,x.get("taxTreatment") or "")
a=collections.Counter(map(key,old["records"])); b=collections.Counter(map(key,mdic+ipi))
for tax in ["II","IPI"]:
    added=[(k,n) for k,n in (b-a).items() if k[0]==tax]
    removed=[(k,n) for k,n in (a-b).items() if k[0]==tax]
    print("DIFF",tax,"added",sum(n for _,n in added),"removed",sum(n for _,n in removed))
    for k,n in added[:12]: print("ADDED",k,n)
    for k,n in removed[:12]: print("REMOVED",k,n)
out={"publicationStatus":"review_only","mdic":mdic,"ipi":ipi,"unresolvedTipiRows":unresolved,"added":[[list(k),n] for k,n in (b-a).items()],"removed":[[list(k),n] for k,n in (a-b).items()]}
Path("/tmp/review/semantic-review.json").write_text(json.dumps(out,ensure_ascii=False),encoding="utf8")
print("REVIEW_REQUIRED: no automatic publication")
