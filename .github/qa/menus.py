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
