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
# Build review evidence by affected NCM and component; no published files are touched.
affected=sorted({(k[0],k[1]) for k in set(a)|set(b) if a[k]!=b[k]})
old_by=collections.defaultdict(list); new_by=collections.defaultdict(list)
for record in old["records"]: old_by[(record["tax"],record.get("ncm",record.get("ncmPrefix")))].append(record)
for record in mdic+ipi: new_by[(record["tax"],record.get("ncm",record.get("ncmPrefix")))].append(record)
print("AFFECTED_CODES",len(affected))
for tax in ["II","IPI"]:
    scoped=[k for k in affected if k[0]==tax]
    missing=[k[1] for k in scoped if not new_by[k]]
    print("AFFECTED_TAX",tax,len(scoped),"MISSING_CODES",missing)
    print("AFFECTED_LIST",tax,",".join(k[1] for k in scoped))
# Preserve complete old and new records for legal and historical review.
patch={"publicationStatus":"candidate_only","mdicDate":"2026-12-10","tipiRelease":"novembro/2026",
       "changes":[{"tax":k[0],"code":k[1],"previous":old_by[k],"candidate":new_by[k]} for k in affected]}
Path("/tmp/review/affected-records.json").write_text(json.dumps(patch,ensure_ascii=False,indent=2),encoding="utf8")
# Export a compact, deterministic candidate to the read-only workflow log.
# This contains only public tariff data, never user records or secrets.
import hashlib
compact=json.dumps(patch,ensure_ascii=True,separators=(",",":"))
print("PATCH_SHA256",hashlib.sha256(compact.encode("ascii")).hexdigest())
for offset in range(0,len(compact),2000):
    print("PATCH_CHUNK",offset,json.dumps(compact[offset:offset+2000]))
print("PATCH_END",len(compact))
print("REVIEW_REQUIRED: no automatic publication")
