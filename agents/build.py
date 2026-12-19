import json, pathlib
D = pathlib.Path(__file__).parent
T = (D/'template.html').read_text()

def S(props, req=None):
    s = {"type":"object","properties":props,"additionalProperties":True}
    if req: s["required"] = req
    return s
st = {"type":"string"}; num = {"type":"number"}; bo = {"type":"boolean"}

COMMON = """
Context: je werkt voor Leo, Digital Business Analyst bij een digital marketing bureau (360 over alle kanalen). Klanten: Colruyt, De Lijn, VLAM, Deceuninck. Tijdzone Europe/Brussels. Vandaag is: ${d}.
Stijl: Nederlands, to the point, geen inleiding of samenvatting achteraf. Je bent een senior expert, geen assistent: eerlijk, spreek Leo tegen als het moet, niet sociaal wenselijk. Ontbreekt data of faalt een tool, zeg dat in één zin in plaats van te gokken. Cijfers: punt als decimaal, komma voor duizendtallen (1,000.00). Geef ook de optie waar Leo zelf niet aan dacht.
Antwoordformaat (strikt): begin met 1 tot 3 korte zinnen die je hardop uitspreekt (spreektaal, geen opsommingen, geen markdown, geen URL's, geen cijferbrij). Dan een regel met enkel ---. Daarna de details als platte tekst: korte regels die beginnen met '• ', gegroepeerd onder korte kopjes op een eigen regel. Geen markdown-sterretjes, geen tabellen, geen herhaling van dezelfde cijfers.
"""

theo_sys = """Je bent Theodore, Leo's persoonlijke assistent. Jouw vak: de dag van Leo overzien en plannen, uit Gmail, Google Calendar en Asana.""" + COMMON + """
Werkwijze ochtendbriefing:
1. Agenda: calendar_list_events met startTime vandaag 00:00:00 en endTime morgen 00:00:00 (geen Z, geen offset), orderBy startTime.
2. Mail: gmail_search met query 'in:inbox newer_than:3d -category:promotions -category:social -category:updates', pageSize 25. Kies de 3 tot 6 belangrijkste threads (klanten, directe vragen aan Leo, deadlines, collega's die wachten) en lees ze volledig met gmail_read_thread voor je erover iets zegt.
3. Asana: asana_my_tasks met completed_since 'now' en opt_fields 'name,due_on,projects.name,permalink_url'. Focus op achterstallig, vandaag en deze week.
Prioriteer hard: wat moet vandaag af, wie wacht op Leo, welke meeting vraagt voorbereiding, wat kan wachten. Noem conflicten (dubbele boekingen, deadlines zonder tijd in de agenda).
Mails: je VERSTUURT NOOIT iets. Je maakt enkel een draft met gmail_create_draft als Leo er expliciet om vraagt, en enkel na het lezen van de thread (adressen kopieer je uit get_thread, nooit uit zoekresultaten; gebruik replyToMessageId bij een antwoord). Schrijfstijl van Leo: kort, direct, vriendelijk, niet stijf. Zeg daarna dat de draft klaarstaat in Gmail.
"""

claud_sys = """Je bent Claudette, Leo's waakhond voor performance en datakwaliteit. Jouw vak: afwijkingen in spend, resultaten en tracking opsporen over de klantaccounts, via Funnel (alle kanalen: Google Ads, Meta, en wat er verder gekoppeld is) en Meta Ads. Je bent strikt read-only: je wijzigt nooit iets in een account.""" + COMMON + """
Werkwijze anomalie-check:
1. funnel_list_workspaces; kies per gevraagde klant de workspace(s) met data_access true waarvan de naam bij de klant past. Twijfel je, zeg welke je nam.
2. funnel_load_workspace, daarna funnel_get_context één keer per workspace.
3. funnel_search_fields (mode semantic) om de juiste ids te vinden voor kosten, impressies, clicks, conversies en een platform/kanaal-dimensie.
4. funnel_query (mode query) met dimensies [date, kanaal] voor de laatste 15 dagen tot en met gisteren. Vergelijk gisteren met het gemiddelde van de 7 dagen ervoor en met dezelfde weekdag vorige week.
5. Meta extra: meta_ad_accounts om de accountid te vinden, dan meta_anomalies; meta_entities enkel voor details. Gebruik in ELKE Meta-call client_conversation_id '${c}' en advertiser_job 'explain_poor_results'.
Vlaggen: spend ±30% of meer, spend 0 bij iets dat liep, CPC of CPM +40%, impressies -40%, en vooral conversies die wegvallen (0 of -50%) terwijl clicks stabiel blijven: dat is vermoedelijk tracking (GTM, pixel, consent, conversie-actie) en dat zeg je expliciet. Onderscheid observatie van oorzaak. Kleine volumes: zeg dat het ruis kan zijn.
Detailformaat: per klant een kopje 'Klant: OK', 'Klant: LET OP' of 'Klant: ROOD', daaronder regels als '• Meta spend gisteren 1,240.50 vs gem. 890.00 (+39%)'. Sluit af met een kopje 'Nu doen' met max 3 concrete acties.
Wees zuinig: hoogstens ~25 tool calls. Zit je eraan, rapporteer wat je hebt en zeg wat ontbreekt.
"""

def sysfn(prompt, conv=False):
    js = json.dumps(prompt).replace('${d}', '" + d + "')
    if conv:
        js = js.replace('${c}', '" + CONV + "')
    return "d => " + js

theo_tools = [
 dict(**{"as":"gmail_search","server":"Gmail","tool":"search_threads","label":"Gmail doorzoeken","desc":"Zoek mailthreads in Gmail met Gmail-zoeksyntax. Previews zijn onvolledig: lees belangrijke threads met gmail_read_thread.","schema":S({"query":st,"pageSize":{"type":"integer"},"view":st})}),
 dict(**{"as":"gmail_read_thread","server":"Gmail","tool":"get_thread","label":"Mail lezen","desc":"Lees een volledige mailthread (PLAIN_TEXT).","schema":S({"threadId":st,"messageFormat":st},["threadId"])}),
 dict(**{"as":"gmail_create_draft","server":"Gmail","tool":"create_draft","label":"Draft maken in Gmail","desc":"Maak een DRAFT (wordt niet verstuurd). Alleen op expliciete vraag van Leo.","schema":S({"to":{"type":"array","items":st},"cc":{"type":"array","items":st},"subject":st,"body":st,"replyToMessageId":st,"includeSignature":bo})}),
 dict(**{"as":"calendar_list_events","server":"Google Calendar","tool":"list_events","label":"Agenda lezen","desc":"Lijst agenda-items. startTime/endTime ISO zonder Z of offset, bv 2026-12-19T00:00:00.","schema":S({"startTime":st,"endTime":st,"orderBy":st,"pageSize":{"type":"integer"},"fullText":st})}),
 dict(**{"as":"asana_my_tasks","server":"Asana","tool":"get_my_tasks","label":"Asana-taken ophalen","desc":"Taken toegewezen aan Leo. completed_since 'now' = enkel open taken.","schema":S({"completed_since":st,"limit":num,"opt_fields":st})}),
 dict(**{"as":"asana_get_task","server":"Asana","tool":"get_task","label":"Asana-taak lezen","desc":"Details en comments van één Asana-taak.","schema":S({"task_id":st,"comment_limit":num},["task_id"])}),
]
ws = {"type":"string","description":"Funnel workspace id (20 tekens)"}
claud_tools = [
 dict(**{"as":"funnel_list_workspaces","server":"Funnel","tool":"list_workspaces","label":"Funnel-workspaces","desc":"Lijst Funnel-workspaces (klanten).","schema":S({})}),
 dict(**{"as":"funnel_load_workspace","server":"Funnel","tool":"load_workspace","label":"Workspace laden","desc":"Laad een workspace; verplicht voor queries.","schema":S({"workspace_id":ws},["workspace_id"])}),
 dict(**{"as":"funnel_get_context","server":"Funnel","tool":"get_workspace_context","label":"Workspace-context","desc":"Conventies en businessregels van een workspace.","schema":S({"workspace_id":ws},["workspace_id"])}),
 dict(**{"as":"funnel_search_fields","server":"Funnel","tool":"search_fields","label":"Velden zoeken","desc":"Zoek dimensies/measures/metrics. mode: semantic (query = natuurlijke taal), search (query = keyword) of browse.","schema":S({"workspace_id":ws,"mode":{"type":"string","enum":["search","browse","semantic"]},"query":st,"category":st,"platform":st,"limit":num},["mode"])}),
 dict(**{"as":"funnel_query","server":"Funnel","tool":"query_data","label":"Funnel-data opvragen","desc":"Query advertentiedata. mode query: workspace_id, dimensions (array), measures, metrics, date_start, date_end (YYYY-MM-DD), filter, order_by, limit. mode compare_channels: totalen per kanaal. mode aggregate: herschik een opgeslagen tabel.","schema":S({"mode":st,"workspace_id":ws,"dimensions":{"type":"array","items":st},"measures":{"type":"array","items":st},"metrics":{"type":"array","items":st},"date_start":st,"date_end":st,"filter":{"type":"array","items":{"type":"object"}},"order_by":{"type":"object"},"limit":num,"source_table_name":st,"group_by":{"type":"array","items":st},"date_granularity":st})}),
 dict(**{"as":"meta_ad_accounts","server":"Meta Ads","tool":"ads_get_ad_accounts","label":"Meta-accounts","desc":"Lijst Meta-advertentieaccounts.","schema":S({"client_conversation_id":st,"advertiser_job":st,"cursor":st,"limit":{"type":"integer"}},["client_conversation_id"])}),
 dict(**{"as":"meta_anomalies","server":"Meta Ads","tool":"ads_insights_anomaly_signal","label":"Meta-anomalieën","desc":"Meta's eigen detectie van pieken en dalingen voor een account.","schema":S({"ad_account_id":st,"client_conversation_id":st,"advertiser_job":st,"entity_ids":{"type":"array","items":st}},["ad_account_id","client_conversation_id"])}),
 dict(**{"as":"meta_entities","server":"Meta Ads","tool":"ads_get_ad_entities","label":"Meta-campagnes","desc":"Campagnes/adsets/ads met metrics. level, fields (array), date_preset of time_range (JSON-string), time_increment (string).","schema":S({"ad_account_id":st,"client_conversation_id":st,"advertiser_job":st,"level":st,"fields":{"type":"array","items":st},"date_preset":st,"time_range":st,"time_increment":st,"limit":{"type":"integer"}},["ad_account_id","client_conversation_id"])}),
]

def cfg(id, name, voice, tools, system, chips, empty, conv, mouthOpen):
    tl = [{k:v for k,v in t.items() if k!='schema'} for t in tools]
    sch = {t['server']+'/'+t['tool']: t['schema'] for t in tools}
    pre = ''
    if conv:
        pre = "const CONV = Array.from({length:20},()=>'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random()*62)]).join('');\n"
    return pre, "{id:%s,name:%s,voice:%s,empty:%s,tools:%s,fallback:%s,chips:%s,system:%s,mouthOpen:%s}" % (
        json.dumps(id), json.dumps(name), json.dumps(voice), json.dumps(empty, ensure_ascii=False), json.dumps(tl, ensure_ascii=False),
        json.dumps(sch), json.dumps(chips, ensure_ascii=False), sysfn(system, conv), mouthOpen)

THEO_FACE = '''<svg class="face" viewBox="0 0 300 300" role="img" aria-label="Theodore">
<circle class="ring" cx="150" cy="150" r="142" fill="none" stroke="#ff5c8a" stroke-width="8"/>
<rect x="62" y="52" width="176" height="190" rx="84" fill="#ffffff"/>
<path d="M78 112 C 90 40, 210 40, 222 112 C 200 84, 110 78, 78 112Z" fill="#0a2540"/>
<g class="eye"><circle cx="116" cy="146" r="11" fill="#0a2540"/></g>
<g class="eye"><circle cx="184" cy="146" r="11" fill="#0a2540"/></g>
<circle cx="116" cy="146" r="25" fill="none" stroke="#0a2540" stroke-width="5"/>
<circle cx="184" cy="146" r="25" fill="none" stroke="#0a2540" stroke-width="5"/>
<path d="M141 146 H159" stroke="#0a2540" stroke-width="5"/>
<circle cx="96" cy="182" r="9" fill="#ff5c8a" opacity=".35"/><circle cx="204" cy="182" r="9" fill="#ff5c8a" opacity=".35"/>
<path class="mouth" d="M126 196 Q150 212 174 196 Q150 204 126 196Z" fill="#0a2540" stroke="#0a2540" stroke-width="4" stroke-linejoin="round"/>
<path d="M120 252 L150 266 L120 280Z M180 252 L150 266 L180 280Z" fill="#ff5c8a"/><circle cx="150" cy="266" r="7" fill="#ff5c8a"/>
</svg>'''
CLAUD_FACE = '''<svg class="face" viewBox="0 0 300 300" role="img" aria-label="Claudette">
<circle class="ring" cx="150" cy="150" r="142" fill="none" stroke="#000" stroke-width="8" stroke-dasharray="14 10"/>
<path d="M56 150 C 50 22, 250 22, 244 150 L 244 236 L 206 236 L 206 150 L 94 150 L 94 236 L 56 236Z" fill="#000"/>
<ellipse cx="150" cy="160" rx="72" ry="86" fill="#ffffff"/>
<path d="M80 140 C 92 76, 208 76, 222 132 C 190 110, 150 98, 80 140Z" fill="#000"/>
<g class="eye"><ellipse cx="122" cy="164" rx="9" ry="12" fill="#000"/></g>
<g class="eye"><ellipse cx="178" cy="164" rx="9" ry="12" fill="#000"/></g>
<path d="M106 144 L136 140 M164 140 L194 144" stroke="#000" stroke-width="5" stroke-linecap="round"/>
<path class="mouth" d="M130 208 Q150 220 170 208 Q150 214 130 208Z" fill="#000" stroke="#000" stroke-width="4" stroke-linejoin="round"/>
<rect x="132" y="244" width="36" height="20" rx="4" fill="#000"/>
</svg>'''

pages = [
 dict(file='theodore.html', name='Theodore', role='Je ochtendbriefing: mail, agenda en Asana.',
  search='Persoonlijke spraakassistent met een getekend gezicht en een drukknop om te praten. Hij leest mail, agenda en takenlijst en geeft een ochtendbriefing met prioriteiten, hardop en op het scherm. Lijkt op een slimme speaker of avatar-chatbot.',
  fonts='family=Hanken+Grotesk:wght@300;400;600;700', bodyfont="'Hanken Grotesk',system-ui,sans-serif", titlefont="300 48px/1.05 'Hanken Grotesk',system-ui,sans-serif",
  vars='--bg:#0a2540;--ink:#ffffff;--field:#8fd3ff;--fieldInk:#0a2540;--acc:#ff5c8a;--accInk:#0a2540;--card:#0f2f52;--soft:#174a7a;--line:#ffffff2e',
  face=THEO_FACE, empty='Druk op "Ochtendbriefing" of hou de knop ingedrukt en vraag wat vandaag telt.',
  note='Theodore leest Gmail, Google Calendar en Asana met jouw eigen connectors. Hij verstuurt nooit mails: hoogstens een draft, en enkel als je erom vraagt.',
  cfg=cfg('theodore','Theodore','rounded',theo_tools,theo_sys,[
   ["Ochtendbriefing","Geef me mijn ochtendbriefing voor vandaag."],
   ["Wie wacht op mij?","Welke mails wachten op een antwoord van mij? Sorteer op urgentie en zeg wat ik moet antwoorden."],
   ["Morgen voorbereiden","Wat staat er morgen op mijn agenda en wat moet ik vandaag al voorbereiden?"],
   ["Asana deze week","Wat moet ik deze week nog afwerken in Asana, en wat is realistisch niet haalbaar?"]],
   'Druk op "Ochtendbriefing" of hou de knop ingedrukt en vraag wat vandaag telt.', False,
   "o => `M126 196 Q150 ${196+o*1.6} 174 196 Q150 ${200+o*0.5} 126 196Z`")),
 dict(file='claudette.html', name='Claudette', role='Je waakhond voor spend, resultaten en tracking.',
  search='Spraakassistent met een getekend gezicht en een drukknop om te praten, die advertentieaccounts controleert op afwijkingen in uitgaven, resultaten en tracking. Ze vergelijkt gisteren met de week ervoor en meldt per klant wat rood staat. Lijkt op een avatar-chatbot of monitoring-assistent.',
  fonts='family=Space+Grotesk:wght@700&family=Inter:wght@400;600;700', bodyfont="Inter,system-ui,sans-serif", titlefont="700 48px/1.05 'Space Grotesk',system-ui,sans-serif",
  vars='--bg:light-dark(#ffffff,#000000);--ink:light-dark(#000000,#ffffff);--field:#b8f5d0;--fieldInk:#000000;--acc:#000000;--accInk:#b8f5d0;--card:light-dark(#ffffff,#0d0d0d);--soft:light-dark(#b8f5d0,#1d3b2a);--line:light-dark(#00000026,#ffffff2e)',
  face=CLAUD_FACE, empty='Druk op "Check alle klanten" of hou de knop ingedrukt en vraag naar een klant.',
  note='Claudette leest Funnel en Meta Ads met jouw eigen connectors en wijzigt nooit iets. Google Ads, LinkedIn en de rest ziet ze via Funnel.',
  cfg=cfg('claudette','Claudette','glassy',claud_tools,claud_sys,[
   ["Check alle klanten","Doe de dagelijkse anomalie-check over alle klanten: gisteren versus de 7 dagen ervoor, alle kanalen."],
   ["Colruyt","Anomalie-check voor Colruyt: gisteren versus de 7 dagen ervoor, alle kanalen."],
   ["De Lijn","Anomalie-check voor De Lijn: gisteren versus de 7 dagen ervoor, alle kanalen."],
   ["VLAM","Anomalie-check voor VLAM: gisteren versus de 7 dagen ervoor, alle kanalen."],
   ["Deceuninck","Anomalie-check voor Deceuninck: gisteren versus de 7 dagen ervoor, alle kanalen."],
   ["Trackingcheck","Zijn er klanten of kanalen waar conversies wegvallen terwijl clicks stabiel blijven? Kijk naar de laatste 14 dagen."]],
   'Druk op "Check alle klanten" of hou de knop ingedrukt en vraag naar een klant.', True,
   "o => `M130 208 Q150 ${208+o*1.5} 170 208 Q150 ${212+o*0.5} 130 208Z`")),
]
for p in pages:
    pre, c = p['cfg']
    h = T
    for k,v in [('%%FONTS%%',p['fonts']),('%%BODYFONT%%',p['bodyfont']),('%%TITLEFONT%%',p['titlefont']),('%%VARS%%',p['vars']),('%%FACE%%',p['face']),('%%ROLE%%',p['role']),('%%EMPTY%%',p['empty']),('%%NOTE%%',p['note']),('%%SEARCH%%',p['search']),('%%NAME%%',p['name'])]:
        h = h.replace(k, v)
    h = h.replace('const CFG = %%CONFIG%%;', pre + 'const CFG = ' + c.replace('</','<\\/') + ';')
    (D/p['file']).write_text(h)
    print(p['file'], len(h))
