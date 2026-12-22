"""Check both role menus with the release assets and disposable local users."""
import os
import runpy
from playwright.sync_api import expect, sync_playwright

lib = runpy.run_path('tests/browser-render.py')
base, go, heading = (lib[k] for k in ('base', 'go', 'heading'))
sections = {
    'profiles': 'Profile management', 'devices': 'Devices', 'browsers': 'Browser setup',
    'account': 'Account & security', 'activity': 'Activity', 'settings': 'Settings'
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


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', headless=True)
    try:
        for role in ('user', 'admin'):
            check_role(browser, role)
    finally:
        browser.close()
