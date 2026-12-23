"""Check both role menus with the release assets and disposable local users."""
import os
import runpy
from playwright.sync_api import expect, sync_playwright

lib = runpy.run_path('tests/browser-render.py')
base, go, heading = (lib[k] for k in ('base', 'go', 'heading'))
sections = {
    'profiles': 'Profile management', 'devices': 'Devices', 'browsers': 'Browser setup',
    'team':'Team', 'account': 'Account & security', 'activity': 'Activity', 'settings': 'Settings'
}


def check_role(browser, role):
    context = browser.new_context()
    try:
        context.route('**/*', lambda route: route.continue_()
                      if route.request.url.startswith(base + '/') else route.abort())
        page = context.new_page()
        page.set_default_timeout(10000)
        errors = []
        page.on('pageerror', lambda error: errors.append(type(error).__name__))
        go(page, '/login')
        page.locator('#auth-form [name=email]').fill(role + '@stage.invalid')
        page.locator('#auth-form [name=password]').fill(os.environ['SMP_MENU_PASSWORD'])
        page.locator('#auth-form button[type=submit]').click()
        heading(page, 'Dashboard')
        menu = dict(sections)
        if role == 'admin':
            menu['admin'] = 'Administration'
        else:
            go(page, '/dashboard/admin')
            heading(page, 'Dashboard')
            expect(page).to_have_url(base + '/dashboard')
            expect(page.locator('.sidebar [data-nav="admin"]')).to_have_count(0)
            assert context.request.get(base + '/api/admin/stats').status == 403
            print('PASS member cannot see or open administration or read its API')
        menu['overview'] = 'Dashboard'
        for width, height in [(1440, 900), (820, 1024), (390, 844), (320, 640)]:
            page.set_viewport_size({'width': width, 'height': height})
            expect(page.locator('.sidebar [data-nav]')).to_have_count(len(menu))
            for section, title in menu.items():
                link = page.locator('.sidebar [data-nav="' + section + '"]')
                link.click()
                heading(page, title)
                expect(link).to_have_attribute('aria-current', 'page')
                expect(page.locator('.sidebar [aria-current=page]')).to_have_count(1)
                suffix = '' if section == 'overview' else '/' + section
                expect(page).to_have_url(base + '/dashboard' + suffix)
                lib['layout'](page)
                if section in ('devices', 'account', 'browsers'):
                    jumps = page.locator('.db-jump a')
                    assert jumps.count() >= 3
                    for link in jumps.all():
                        destination = link.get_attribute('href')
                        assert destination.startswith('#') and len(destination) > 1
                        link.click()
                        expect(page).to_have_url(base + '/dashboard' + suffix + destination)
                        expect(page.locator(destination)).to_be_visible()
                if section == 'admin':
                    region = page.locator('#admin-region')
                    expect(region).to_contain_text('Total accounts')
                    expect(region).to_contain_text('Recent activity')
                    expect(region.locator('.metric').first).to_have_text('2')
                    lib['layout'](page)
            lib['guide_round_trip'](page, page.locator('#wb-help'), 'Workspace guide')
            heading(page, 'Dashboard')
            assert not errors, errors
            print('PASS', role, width, len(menu), 'menu destinations and guide return')
        # Check the guide deep links, overview quick tools and Finish setup controls.
        for section, title in menu.items():
            if section == 'overview':
                continue
            page.locator('#wb-help').click()
            panel = page.locator('.wb-manual')
            item = panel.locator('details').filter(has=page.locator('[data-nav="' + section + '"]'))
            expect(item).to_have_count(1)
            if item.get_attribute('open') is None:
                item.locator('summary').click()
            item.locator('[data-nav]').click()
            heading(page, title)
            expect(page).to_have_url(base + '/dashboard/' + section)
            page.locator('.sidebar [data-nav="overview"]').click()
            heading(page, 'Dashboard')
        print('PASS', role, 'guide links', len(menu) - 1)
        shortcuts = {
            'profiles#presets': '#preset-panel', 'settings#ws-addons': '#ws-addons',
            'settings#ws-verify': '#ws-verify', 'activity': '#history-category'
        }
        for path, target in shortcuts.items():
            link = '/dashboard/' + path
            page.locator('.ws-tools a[href="' + link + '"]').click()
            expect(page).to_have_url(base + link)
            expect(page.locator(target)).to_be_visible()
            page.locator('.sidebar [data-nav="overview"]').click()
            heading(page, 'Dashboard')
        print('PASS', role, '4 overview shortcuts')
        for section in ('devices', 'browsers', 'account'):
            page.locator('.wb-path [data-step="' + section + '"]').click()
            heading(page, menu[section])
            page.locator('.sidebar [data-nav="overview"]').click()
            heading(page, 'Dashboard')
        for section in ('profiles', 'devices', 'browsers', 'account'):
            page.locator('.sidebar [data-nav="settings"]').click()
            page.locator('.ws-jump a[href="#ws-guide"]').click()
            page.locator('#ws-guide a[href="/dashboard/' + section + '"]').click()
            heading(page, menu[section])
        print('PASS', role, 'setup checklist links and 4 Finish setup buttons')
        page.locator('header [data-op="logout"]').click()
        heading(page, 'Welcome back')
        assert not errors, errors
        print('PASS', role, 'sign out')
    finally:
        context.close()



def collaboration_test(browser):
    contexts = []
    errors = []
    def open_user(role,width):
        ctx=browser.new_context(viewport={'width':width,'height':900})
        contexts.append(ctx)
        ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base + '/') else route.abort())
        p=ctx.new_page()
        p.on('pageerror',lambda exc: errors.append(type(exc).__name__))
        p.set_default_timeout(12000)
        go(p,'/login')
        p.locator('#auth-form [name=email]').fill(role+'@stage.invalid')
        p.locator('#auth-form [name=password]').fill(os.environ['SMP_MENU_PASSWORD'])
        p.locator('#auth-form button[type=submit]').click()
        heading(p,'Dashboard')
        return p
    def team(p):
        go(p,'/dashboard/team')
        heading(p,'Team')
        expect(p.locator('#team-list')).to_contain_text('No shared projects')
    def confirm(p,what):
        p.locator('[data-team="'+what+'"]').click()
        p.locator('#team-list [data-yes]').click()
    def invite():
        p.locator('#team-start').click()
        p.locator('#team-invite [name=project]').fill('Review project')
        p.locator('#team-invite [name=email]').fill('admin@stage.invalid')
        p.locator('#team-search').fill('no such name')
        p.locator('#team-all').click()
        expect(p.locator('#team-count')).to_have_text('0 / 200 selected')
        p.locator('#team-search').fill('')
        p.locator('#team-all').click()
        expect(p.locator('#team-count')).to_have_text('200 / 200 selected')
        p.locator('#team-clear').click()
        p.locator('#team-all').click()
        lib['layout'](p)
        p.locator('#team-invite button[type=submit]').click()
        expect(p.locator('#team-code')).to_be_visible()
        expect(p.locator('#team-status')).to_contain_text('Invitation created')
        code=p.locator('#team-code input').input_value()
        assert len(code)==64
        p.locator('#team-copy').click()
        p.locator('#team-code [data-close]').click()
        expect(p.locator('#team-code input')).to_have_value('')
        m.locator('#team-enter').click()
        m.locator('#team-join [name=code]').fill(code)
        m.locator('#team-join button[type=submit]').click()
        expect(m.locator('#team-status')).to_contain_text('Project joined')
        p.locator('#team-refresh').click()
        expect(p.locator('[data-note]')).to_be_visible()
    try:
        p=open_user('user',1440)
        m=open_user('admin',390)
        go(p,'/dashboard/profiles')
        p.locator('#pt-import').click()
        panel=p.locator('.mp-import-panel')
        import io, zipfile
        with p.expect_download() as received:
            panel.locator('#mp-import-xlsx').click()
        with zipfile.ZipFile(received.value.path()) as z:
            parts = {name:z.read(name) for name in z.namelist()}
        sheet='xl/worksheets/sheet1.xml'
        data=parts[sheet].decode()
        header=data[:data.index('</row>')+6]
        suffix=data[data.index('</sheetData>'):]
        cells=[]
        for n in range(2,202):
            values=['Review '+str(n-1),'','desktop','Windows','Chrome','Schedule']
            fields=''.join(f'<c r="{chr(65+col)}{n}" t="inlineStr"><is><t>{value}</t></is></c>' for col,value in enumerate(values))
            cells.append(f'<row r="{n}">{fields}</row>')
        parts[sheet]=(header+''.join(cells)+suffix).encode()
        output=io.BytesIO()
        with zipfile.ZipFile(output,'w',compression=zipfile.ZIP_DEFLATED) as z:
            for name,data in parts.items(): z.writestr(name,data)
        panel.locator('[type=file]').set_input_files(dict(name='approved.xlsx',
            mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer=output.getvalue()))
        expect(panel.locator('button[type=submit]')).to_have_text('Review 200 profiles')
        panel.locator('button[type=submit]').click()
        panel.locator('#mp-import-confirm').click()
        expect(p.locator('#status')).to_contain_text('200 profiles created',timeout=18000)
        expect(p.locator('[data-pt-pick]')).to_have_count(50)
        p.locator('#pt-next').click()
        p.locator('#pt-prev').click()
        for action in ('add','remove'):
            p.locator('#pt-select-filtered').click()
            expect(p.locator('#pt-export-scope')).to_contain_text('200 selected')
            p.locator('#pt-bulk-tag').fill('sample')
            trigger=p.locator('[data-pt-tag-action="'+action+'"]')
            trigger.click()
            p.locator('#pt-tag-cancel').click()
            trigger.click()
            p.locator('#pt-tag-apply').click()
            expect(p.locator('#pt-bulk-tag')).to_have_count(0,timeout=18000)
            expect(p.locator('#status')).to_contain_text('Tag #sample')
        p.locator('#pt-export').click()
        p.locator('#pt-export-cancel').click()
        p.locator('#pt-export').click()
        with p.expect_download() as event:
            p.locator('#pt-export-apply').click()
        import csv
        with event.value.path().open(encoding='utf-8-sig',newline='') as fh:
            assert len(list(csv.DictReader(fh)))==200
        print('PASS 200 XLSX profiles created, paged, selected, tagged, untagged and exported in Chrome')
        go(p,'/dashboard/devices')
        expect(p.locator('#net-select-filtered')).to_be_enabled()
        p.locator('#net-select-filtered').click()
        expect(p.locator('#net-count')).to_contain_text('200 / 200')
        p.locator('#net-clear-filtered').click()
        expect(p.locator('#net-count')).to_contain_text('0 / 200')
        for operation,result in [('save','Saved'),('clear','Cleared')]:
            p.locator('#net-select-filtered').click()
            if operation=='save':
                p.locator('#net-expected').fill('2001:db8::21')
            p.locator('#net-'+operation).click()
            p.locator('#net-apply').click()
            expect(p.locator('#net-status')).to_have_text(result+' for 200 profiles.',timeout=15000)
        print('PASS filtered network selection, save and clear for 200 profiles')
        team(p)
        team(m)
        p.locator('#team-start').click()
        p.locator('#team-invite [data-close]').click()
        m.locator('#team-enter').click()
        m.locator('#team-join [data-close]').click()
        invite()
        expect(m.locator('[data-note]')).to_have_count(0)
        m.locator('#team-list summary').click()
        expect(m.locator('#team-list li')).to_have_count(200)
        lib['layout'](m)
        m.locator('#team-list summary').click()
        p.locator('[data-team=role]').click()
        p.locator('[data-no]').click()
        confirm(p,'role')
        expect(p.locator('#team-status')).to_have_text('Role changed.')
        m.locator('#team-refresh').click()
        m.locator('[data-note] input').fill('Reviewed')
        m.locator('[data-note] button').click()
        expect(m.locator('#team-status')).to_have_text('Project note saved.')
        p.locator('#team-refresh').click()
        expect(p.locator('[data-note] input')).to_have_value('Reviewed')
        confirm(p,'revoke')
        expect(p.locator('#team-list')).to_contain_text('No shared projects')
        m.locator('#team-refresh').click()
        expect(m.locator('#team-list')).to_contain_text('No shared projects')
        invite()
        confirm(m,'leave')
        expect(m.locator('#team-list')).to_contain_text('No shared projects')
        p.locator('#team-refresh').click()
        expect(p.locator('#team-list')).to_contain_text('No shared projects')
        assert not errors, errors
        print('PASS owner and recipient invites, role change, shared note, revocation and leave across desktop and phone')

        # Additional controls. All data stays on the disposable runner.
        go(m,'/dashboard/account')
        m.locator('#mfa-start').click()
        m.locator('#mfa-cancel').click()
        expect(m.locator('#mfa-step form')).to_have_count(0)
        go(m,'/dashboard/profiles')
        m.locator('#pt-import').click()
        with m.expect_download() as csv_sample:
            m.locator('#mp-import-csv').click()
        assert csv_sample.value.suggested_filename.endswith('.csv')
        assert csv_sample.value.path().stat().st_size > 20
        m.locator('.mp-import-cancel').click()
        m.locator('#preset-manage').click()
        m.locator('#preset-name').fill('Review preset')
        m.locator('#preset-save').click()
        expect(m.locator('#pt-preset option').filter(has_text='Review preset')).to_have_count(1)
        m.reload()
        m.locator('#preset-manage').click()
        m.locator('[data-preset-edit]').click()
        m.locator('#preset-cancel').click()
        expect(m.locator('#preset-cancel')).to_be_hidden()
        m.locator('[data-preset-delete]').click()
        m.locator('#preset-keep').click()
        expect(m.locator('#preset-confirm-delete')).to_be_hidden()
        m.locator('#preset-close').click()
        expect(m.locator('#preset-panel')).to_be_hidden()
        print('PASS mobile MFA cancel, CSV template, preset cancel, keep and close')
        # The local server sees loopback, so supply a reserved documentation address
        # strictly for the two copy controls. No network reference is saved here.
        p.route(base+'/api/connection', lambda route: route.fulfill(json={'source':'peer','address':'192.0.2.83'}))
        go(p,'/dashboard/profiles')
        p.locator('.pt-new').click()
        p.locator('#create-check').click()
        p.locator('#create-use').click()
        expect(p.locator('#create-ip')).to_have_value('192.0.2.83')
        p.locator('#cancel-modal').click()
        go(p,'/dashboard/devices')
        p.locator('#net-select-filtered').click()
        p.locator('#net-check').click()
        p.locator('#net-use').click()
        expect(p.locator('#net-expected')).to_have_value('192.0.2.83')
        p.locator('#net-none').click()
        expect(p.locator('#net-count')).to_contain_text('0 / 200')
        print('PASS copy controls with a reserved IP fixture, cancel and deselect all')
        assert not errors, errors
    finally:
        for ctx in contexts:ctx.close()

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', headless=True)
    try:
        for role in ('user', 'admin'):
            check_role(browser, role)
        collaboration_test(browser)
    finally:
        browser.close()
