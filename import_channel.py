#!/usr/bin/env python3
"""واردکننده PDFهای قبلی کانال به آروان: pip install telethon boto3
TELEGRAM_API_ID=.. TELEGRAM_API_HASH=.. ARVAN_ACCESS_KEY=.. ARVAN_SECRET_KEY=.. python3 import_channel.py @channel"""
import os,sys,pathlib,json,asyncio
MAX=20*1024*1024
ENDPOINT=os.environ.get("ARVAN_ENDPOINT","https://s3.ir-tbz-sh1.arvanstorage.ir")
BUCKET=os.environ.get("ARVAN_BUCKET","ketabkhane-ma")
def s3():
    import boto3
    return boto3.client("s3",endpoint_url=ENDPOINT,aws_access_key_id=os.environ["ARVAN_ACCESS_KEY"],aws_secret_access_key=os.environ["ARVAN_SECRET_KEY"],region_name=os.environ.get("ARVAN_REGION","ir-tbz-sh1"))
def load_books(c):
    try:
        return json.loads(c.get_object(Bucket=BUCKET,Key="books.json")["Body"].read())
    except Exception: return []
async def main():
    from telethon import TelegramClient
    channel=sys.argv[1] if len(sys.argv)>1 else os.environ.get("CHANNEL")
    if not channel: sys.exit("استفاده: python3 import_channel.py @channel")
    cl=s3(); books=load_books(cl); done=0
    client=TelegramClient("ketabkhane_import",int(os.environ["TELEGRAM_API_ID"]),os.environ["TELEGRAM_API_HASH"])
    await client.start()
    async for msg in client.iter_messages(channel):
        doc=msg.file
        if not doc or not (doc.name or "").lower().endswith(".pdf"): continue
        if doc.size and doc.size>MAX: print("⏭ رد شد (بزرگ):",doc.name); continue
        path=await msg.download_media(file="/tmp/tgbook.pdf"); data=pathlib.Path(path).read_bytes()
        if len(data)>MAX: continue
        bid="tg"+str(msg.id); key=f"books/{bid}.pdf"
        cl.put_object(Bucket=BUCKET,Key=key,Body=data,ContentType="application/pdf")
        title=((msg.text or doc.name).split("\n")[0] or doc.name).replace(".pdf","")[:200]
        books.insert(0,{"id":bid,"title":title,"author":"","cat":"عمومی","desc":(msg.text or "")[:500],"sizeMB":f"{len(data)/1048576:.2f}","dl":0,"fileUrl":f"{ENDPOINT}/{BUCKET}/{key}","source":"telegram-import","date":msg.date.isoformat()})
        cl.put_object(Bucket=BUCKET,Key="books.json",Body=json.dumps(books,ensure_ascii=False,indent=2).encode(),ContentType="application/json")
        done+=1; print("✅",title)
    print("تمام شد، اضافه‌شده:",done); await client.disconnect()
if __name__=="__main__": asyncio.run(main())
