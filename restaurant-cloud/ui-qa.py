import json, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
from pathlib import Path
BASE='http://127.0.0.1:18732/'
API='https://landmark-restaurant-service.jaybee-studio.workers.dev/api/service'
def route(r):
 if r.request.method=='OPTIONS': return r.fulfill(status=204,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type,authorization','Access-Control-Allow-Methods':'POST, OPTIONS'})
 req=urllib.request.Request('http://127.0.0.1:18733/api/service',data=r.request.post_data.encode(),headers={'Content-Type':'application/json',**({'Authorization':r.request.headers['authorization']} if 'authorization' in r.request.headers else {})})
 try:
  with urllib.request.urlopen(req) as resp: status,body=resp.status,resp.read()
 except urllib.error.HTTPError as e: status,body=e.code,e.read()
 r.fulfill(status=status,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body=body)
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 desktop=b.new_context(viewport={'width':1280,'height':900})
 desktop.route(API,route)
 staff=desktop.new_page();errors=[]
 staff.on('pageerror',lambda e:errors.append(str(e)))
 staff.goto(BASE+'index.html')
 staff.locator('#roleRestaurant').click()
 staff.get_by_role('button',name='Демо системд нэвтрэх').click()
 staff.get_by_role('button',name='Кассын мэдэгдэл',exact=True).click()
 staff.get_by_text('Төхөөрөмж хооронд холбох · кассын эрх').click()
 staff.get_by_label('Кассын серверийн эрх').fill('a'*64)
 staff.get_by_role('button',name='Холбох',exact=True).click()
 staff.locator('#guestInboxBanner').get_by_text('Холбогдсон',exact=False).wait_for()
 staff.locator('.pos-tabbar').get_by_role('button',name='QR меню',exact=True).click()
 staff.locator('#qr-table-1 a').wait_for()
 url=staff.locator('#qr-table-1 a').get_attribute('href')
 assert '#key=' in url,url
 # The protected link comes from the actual staff-tables API result, not a hardcoded credential.
 qr_url=BASE+'restaurant-menu.html?table=1'+url[url.index('#'):]
 mobile=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
 mobile.route(API,route)
 guest=mobile.new_page();guest.on('pageerror',lambda e:errors.append(str(e)))
 guest.goto(qr_url)
 guest.get_by_role('button',name='Американо нэмэх').click()
 guest.get_by_role('button',name='Паста нэмэх').click()
 guest.get_by_role('button',name='Захиалах',exact=True).click()
 guest.get_by_text('Захиалга касс руу илгээгдлээ',exact=False).wait_for()
 assert guest.locator('#guestQr').count()==0
 assert guest.get_by_text('Захиалгын код үүсгэх',exact=True).count()==0
 staff.get_by_role('button',name='Кассын мэдэгдэл',exact=True).click()
 staff.get_by_role('button',name='Шинэчлэх',exact=True).click()
 staff.get_by_text('Ширээ 1 · Шинэ захиалга',exact=True).wait_for()
 assert '40,500' in staff.locator('#guestOrderQueue').inner_text()
 staff.get_by_role('button',name='Касст нэмэх',exact=True).click()
 staff.get_by_text('QR менюгийн захиалга',exact=True).first.wait_for()
 guest.get_by_text('Касс захиалгыг хүлээн авлаа',exact=False).wait_for(timeout=14000)
 staff.reload()
 staff.locator('#roleRestaurant').click()
 staff.get_by_role('button',name='Демо системд нэвтрэх').click()
 staff.get_by_role('button',name='Кассын мэдэгдэл',exact=True).click()
 staff.get_by_role('button',name='Шинэчлэх',exact=True).click()
 staff.get_by_text('Шинэ захиалга алга.',exact=True).wait_for()
 assert not errors,errors
 print('PASS: isolated staff and phone, table-specific protected QR, no order code, 40,500 Mongolian total, cashier notification/acceptance, persisted state after reload')
 b.close()
