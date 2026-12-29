#!/usr/bin/env python3
"""Populate a private staff deployment's OCR static assets. Run at build time, never with guest data."""
from argparse import ArgumentParser
from pathlib import Path
import hashlib,base64,io,tarfile,urllib.request

PACKAGES = [
 ("tesseract.js", "https://registry.npmjs.org/tesseract.js/-/tesseract.js-6.0.1.tgz",
  "/sPvMvrCtgxnNRCjbTYbr7BRu0yfWDsMZQ2a/T5aN/L1t8wUQN6tTWv6p6FwzpoEBA0jrN2UD2SX4QQFRdoDbA==",
  {"package/dist/tesseract.min.js":"tesseract.min.js","package/dist/worker.min.js":"worker.min.js"}),
 ("tesseract.js-core", "https://registry.npmjs.org/tesseract.js-core/-/tesseract.js-core-6.0.0.tgz",
  "1Qncm/9oKM7xgrQXZXNB+NRh19qiXGhxlrR8EwFbK5SaUbPZnS5OMtP/ghtqfd23hsr1ZvZbZjeuAGcMxd/ooA==",
  {**{"package/"+n:"core/"+n for n in ["tesseract-core.wasm.js","tesseract-core-simd.wasm.js","tesseract-core-lstm.wasm.js","tesseract-core-simd-lstm.wasm.js","tesseract-core.wasm","tesseract-core-simd.wasm","tesseract-core-lstm.wasm","tesseract-core-simd-lstm.wasm"]},"package/LICENSE":"LICENSE-Apache-2.0"}),
 ("mon traineddata", "https://registry.npmjs.org/@tesseract.js-data/mon/-/mon-1.0.0.tgz",
  "kleQBwhxH7FDpoqO+kZVmTFCOS+/Ml36aEcOH2WETqAiAsyUc0y08IXSFbKgJVGdxE2JrhI+jDiEH9t/4VYubA==",
  {"package/4.0.0_best_int/mon.traineddata.gz":"lang/mon.traineddata.gz","package/README.md":"NOTICE-mon-package.md"}),
 ("eng traineddata", "https://registry.npmjs.org/@tesseract.js-data/eng/-/eng-1.0.0.tgz",
  "mbTumm6KQPUHyzTPQaF3ObXYnx0SqqfV2nabqFVQBwD6Kl7PhGSLSzOlfFTWy0P3BjghaSKA2W9GB19Jk+ZcTg==",
  {"package/4.0.0_best_int/eng.traineddata.gz":"lang/eng.traineddata.gz","package/README.md":"NOTICE-eng-package.md"}),
]
def verified_assets():
 for name,url,integrity,files in PACKAGES:
  with urllib.request.urlopen(url,timeout=90) as response:
   data=response.read(80*1024*1024+1)
  if len(data)>80*1024*1024 or base64.b64encode(hashlib.sha512(data).digest()).decode()!=integrity:
   raise RuntimeError("Package integrity failed: "+name)
  with tarfile.open(fileobj=io.BytesIO(data),mode="r:gz") as archive:
   for src,dst in files.items():
    member=archive.getmember(src)
    if not member.isfile() or member.size>25*1024*1024: raise RuntimeError("Invalid asset: "+src)
    yield dst,archive.extractfile(member).read()

if __name__=="__main__":
 parser=ArgumentParser();parser.add_argument("output",type=Path,help="Private static asset directory served as /ocr");parser.add_argument("--verify-only",action="store_true");args=parser.parse_args()
 assets=dict(verified_assets())
 if not args.verify_only:
  if args.output.exists() and any(args.output.iterdir()): raise RuntimeError("Use a new, empty output directory")
  for name,data in assets.items():
   dest=args.output/name;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(data)
 print("Verified",len(assets),"OCR assets,",sum(map(len,assets.values())),"bytes. No guest records used.")
