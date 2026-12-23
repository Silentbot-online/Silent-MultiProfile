"""Run with python3 against a loopback portal or use node release-tools/browser-ci.mjs."""
import base64
import csv
import hashlib
import hmac
import json
import os
import re
import secrets
import sys
import time
from email import message_from_bytes, policy
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

base = os.getenv('PREVIEW_URL', 'http://127.0.0.1:3000').rstrip('/')
origin = urlsplit(base)
if (origin.scheme != 'http' or origin.hostname not in ('127.0.0.1', 'localhost', '::1')
        or origin.username or origin.password or origin.path or origin.query or origin.fragment):
    raise SystemExit('Use a loopback HTTP origin')
manifest = json.loads((Path(__file__).resolve().parents[1] / 'downloads/manifest.json').read_text('utf8'))
viewports = [('desktop', 1660, 891), ('tablet', 820, 1024), ('phone', 390, 844), ('small', 320, 640)]


def layout(page):
    sizes = page.evaluate("""() => {
        const doc = document.documentElement
        return [doc.scrollWidth, innerWidth, doc.scrollHeight, innerHeight]
    }""")
    width, visible, height, window_height = sizes
    assert width <= visible + 1 and height >= window_height > 0, (urlsplit(page.url).path, sizes)


def heading(page, label):
    expect(page.get_by_role('heading', name=label, exact=True)).to_be_visible()
    layout(page)


def go(page, path):
    response = page.goto(base + path, wait_until='domcontentloaded')
    assert response and response.status == 200 and response.url == base + path, path


def guide_round_trip(page, trigger, title, *, nested_firefox=False, escape=False):
    original_url, original_title = page.url, page.title()
    tabs = page.context.pages
    root = page.locator('#root')
    panel = page.locator('#smp-guide')
    trigger.click()
    expect(panel.locator('#smp-heading')).to_have_text(title)
    expect(root).to_be_hidden()
    assert root.evaluate('el => el.inert')
    assert page.url == original_url and page.context.pages == tabs
    layout(page)
    if nested_firefox:
        panel.locator('button[data-install-guide="Firefox"][data-platform="Windows"]').click()
        expect(panel.locator('#smp-heading')).to_have_text('Mozilla Firefox for Windows')
        expect(panel.get_by_role('heading', name='Updates', exact=True)).to_be_visible()
        expect(panel.locator('[data-native-setup]')).to_have_count(0)
        expect(panel.locator('a[href^="https:"]')).to_have_count(0)
        layout(page)
    if escape:
        page.keyboard.press('Escape')
    else:
        panel.locator('#smp-return').click()
    expect(panel).to_have_count(0)
    expect(root).to_be_visible()
    assert not root.evaluate('el => el.inert')
    expect(trigger).to_be_focused()
    assert (page.url, page.title(), page.context.pages) == (original_url, original_title, tabs)
    layout(page)


def auth_test(page):
    go(page, '/')
    expect(page.locator('.landing-hero h1')).to_contain_text('Digital Identity Management')
    layout(page)
    for path in ('/about', '/contact', '/privacy', '/terms', '/login', '/register'):
        expect(page.locator(f'.mast a[href="{path}"]').first).to_be_visible()
    page.locator('.landing-hero a[href="/login"]').click()
    heading(page, 'Welcome back')
    expect(page.get_by_role('button', name='Sign in', exact=True)).to_be_visible()
    expect(page.get_by_label('Email address')).to_be_visible()
    expect(page.get_by_label('Password', exact=True)).to_be_visible()
    for href in ('/privacy', '/terms'):
        expect(page.locator(f'.access-legal a[href="{href}"]')).to_be_visible()
    for label, title in [('Create an account', 'Create your account'),
                         ('Forgot password?', 'Password recovery'),
                         ('Resend verification', 'Email verification')]:
        page.get_by_role('link', name=label, exact=True).click()
        heading(page, title)
        if label == 'Create an account':
            agree = page.locator('[name="agree"]')
            expect(agree).not_to_be_checked()
            assert agree.evaluate('el => el.required && el.validity.valueMissing')
            name = page.locator('#auth-form [name=name]')
            email = page.locator('#auth-form [name=email]')
            name.fill('Unsaved registration')
            email.fill('draft@stage.invalid')
            for path, legal_title in [('/terms', 'Terms of Service'), ('/privacy', 'Privacy Policy')]:
                link = page.locator(f'.agree a[href="{path}"]')
                expect(link).to_be_visible()
                expect(link).to_have_attribute('rel', 'noopener')
                guide_round_trip(page, link, legal_title, escape=path == '/privacy')
                expect(name).to_have_value('Unsaved registration')
                expect(email).to_have_value('draft@stage.invalid')
                if path == '/terms':
                    expect(agree).not_to_be_checked()
                    agree.check()
                else:
                    expect(agree).to_be_checked()
            assert agree.evaluate('el => el.checkValidity()')
        page.get_by_role('link', name='Back to sign in', exact=True).click()
        heading(page, 'Welcome back')
    for path, title in [('/terms', 'Terms of Service'), ('/privacy', 'Privacy Policy'),
                        ('/about', 'About Silent MultiProfile'), ('/contact', 'Contact & Support')]:
        go(page, path)
        heading(page, title)
        expect(page.get_by_role('link', name='Return to Homepage')).to_have_attribute('href', '/')
        expect(page.locator('#network-management, #platforms')).to_have_count(0)
        if path in ('/about', '/contact'):
            main = page.locator('main.company-page')
            expect(main.locator('.company-grid section')).to_have_count(6 if path == '/about' else 4)
            expect(main.locator('.company-actions a').first).to_have_attribute('href', '/contact' if path == '/about' else '/about')
            if path == '/contact':
                expect(main.locator('a[href^="tel:"]')).to_have_attribute('href', 'tel:+15304816886')
                expect(main.locator('a[href^="mailto:"]')).to_have_attribute('href', 'mailto:support@silentbot.online')
                expect(main).to_contain_text('09:00–18:00 UTC')
            layout(page)
    with page.expect_response(lambda r: r.url == base + '/api/me') as signed_out:
        go(page, '/dashboard/settings')
    assert signed_out.value.status == 401
    expect(page).to_have_url(base + '/login?next=%2Fdashboard%2Fsettings')
    heading(page, 'Welcome back')
    expect(page.locator('#workspace-preferences')).to_have_count(0)
    print('PASS signed-out settings deep link preserves the login destination')


def start_and_showcase_test(page):
    go(page, '/')
    domains = page.locator('#features article.domain-card')
    destinations = ['/login', '/verify-email', '/dashboard/profiles', '/resend', '/dashboard/activity', '/start']
    expect(domains).to_have_count(len(destinations))
    for i, destination in enumerate(destinations):
        card = domains.nth(i)
        art = card.locator('svg.domain-art, .domain-art svg')
        expect(art).to_have_count(1)
        expect(art).to_be_visible()
        expect(card.locator('h3')).to_have_count(1)
        expect(card.locator('h3')).to_have_text(re.compile(r'\S'))
        brand = card.locator('h3 a')
        expect(brand).to_have_text(re.compile(r'^Silent MultiProfile\s+\S+'))
        expect(brand).to_have_attribute('href', '#' + card.get_attribute('id'))
        expect(art).to_have_attribute('role', 'img')
        link = card.locator('.domain-actions a[href]')
        expect(link).to_have_count(1)
        expect(link).to_have_attribute('href', destination)
        details = card.locator('details')
        summary = details.locator('summary')
        expect(summary).to_have_text('How it works')
        text = details.locator('p')
        expect(text).to_have_count(1)
        expect(text).to_be_hidden()
        summary.click()
        expect(text).to_be_visible()
        expect(text).to_have_text(re.compile(r'\S'))
        expect(card.locator('code')).to_be_visible()
        expect(card.locator('code')).to_have_text(re.compile(r'\S'))
        expect(link).to_be_visible()
        assert card.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), destination
        layout(page)
        summary.click()
        expect(text).to_be_hidden()
        layout(page)
    domains.last.locator('h3 a').click()
    expect(page).to_have_url(base + '/#maintenance')
    page.reload()
    expect(domains.last).to_be_in_viewport()
    print('PASS named illustration links and direct navigation after reload')
    print('PASS six illustrated domains, workflow links and expandable details')
    for anchor, title, count in [('platforms', 'One Workspace. Multiple Platforms.', 19),
                                 ('network-management', 'Integrated Network Management', 4)]:
        page.locator(f'footer a[href="/#{anchor}"]').click()
        expect(page).to_have_url(base + '/#' + anchor)
        section = page.locator('#' + anchor)
        expect(section).to_be_in_viewport()
        page.reload()
        expect(section).to_be_in_viewport()
        expect(section.get_by_role('heading', name=title, exact=True)).to_be_visible()
        expect(section.locator('li')).to_have_count(count)
        assert section.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), anchor
        layout(page)
    expect(page.locator('#platforms h3')).to_have_count(4)
    expect(page.locator('#platforms a[href="/dashboard/profiles"]')).to_be_visible()
    expect(page.locator('#network-management a[href="/dashboard/devices#network"]')).to_be_visible()
    page.locator('#network-management a[href="/start"]').click()
    expect(page).to_have_url(base + '/start')
    heading(page, 'Connection & device')
    expect(page.locator('#start-checked')).to_contain_text('Checked at')
    print('PASS network and platform links, footer anchors, reload and public connection check')
    go(page, '/')
    links = page.locator('#showcase-files a[download]')
    expect(links).to_have_count(2)
    expect(page.locator('a[href$=".zip"]')).to_have_count(0)
    for entry in manifest['files']:
        if entry['file'].endswith(('.apk', '.exe')):
            expect(page.locator('#showcase-files a[href="/downloads/' + entry['file'] + '"]')).to_be_visible()
    page.locator('.mp-tour-links a[href="#showcase"]').click()
    controls = page.locator('[data-showcase-view]')
    expect(controls).to_have_count(8)
    titles = set()
    for i in range(8):
        action = controls.nth(i)
        action.click()
        expect(action).to_have_attribute('aria-pressed','true')
        expect(page.locator('#showcase button[aria-pressed="true"]')).to_have_count(1)
        titles.add(page.locator('#showcase-screen h3').inner_text())
        layout(page)
    assert len(titles) == 8
    controls.last.press('ArrowRight')
    expect(controls.first).to_be_focused()
    expect(controls.first).to_have_attribute('aria-pressed', 'true')
    page.locator('.mast a[href="/#downloads"]').click()
    expect(page).to_have_url(base + '/#downloads')
    expect(page.locator('#roadmap li')).to_have_count(3)
    page.locator('#roadmap a[href="/start"]').click()
    heading(page,'Connection & device')
    expect(page).to_have_url(base + '/start')
    expect(page.locator('#start-checked')).to_contain_text('Checked at')
    ip = page.locator('#start-ip')
    expected = page.request.get(base + '/api/connection').json()['address']
    assert expected
    expect(ip).to_have_text(expected)
    expect(page.locator('.start-device dd')).to_have_count(6)
    expect(page.locator('#start-size')).to_contain_text('px')
    page.locator('.screen-compare summary').click()
    compare = page.locator('#start-diff')
    page.locator('#start-target').select_option(value='3')
    expect(compare).to_contain_text('Tablet · 768 × 1024')
    page.locator('#start-turn').click()
    expect(compare).to_contain_text('Tablet · 1024 × 768')
    expect(page.locator('#start-turn')).to_have_attribute('aria-pressed', 'true')
    page.locator('#start-reset').click()
    expect(compare).to_contain_text('Phone · 390 × 844')
    expect(page.locator('#start-turn')).to_have_attribute('aria-pressed', 'false')
    layout(page)
    print('PASS device comparison sizes, rotation and reset')
    recorder = page.locator('#local-recorder')
    recorder.locator(':scope > summary').click()
    recorder.locator('#rec-name').fill('Preview QA')
    recorder.locator('#rec-start').click()
    page.locator('#start-target').select_option(value='3')
    page.locator('#start-turn').click()
    recorder.locator('#rec-pause').click()
    page.locator('#start-target').select_option(value='0')
    recorder.locator('#rec-pause').click()
    page.locator('#start-target').select_option(value='4')
    recorder.locator('#rec-stop').click()
    expect(recorder.locator('#rec-status')).to_have_text('Saved 4 steps.')
    expect(recorder.locator('#rec-list')).to_contain_text('Preview QA')
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('#start-checked')).to_contain_text('Checked at')
    recorder.locator(':scope > summary').click()
    expect(recorder.locator('#rec-list')).to_contain_text('Preview QA')
    recorder.locator('#rec-search').fill('missing')
    expect(recorder.locator('#rec-list')).to_contain_text('No matching workflows')
    recorder.locator('#rec-search').fill('')
    recorder.get_by_role('button',name='Review',exact=True).click()
    expect(recorder.locator('#rec-review ol li')).to_have_count(4)
    recorder.get_by_role('button',name='Run once',exact=True).click()
    expect(recorder.locator('#rec-status')).to_have_text('Playback complete: 4 steps verified.')
    expect(page.locator('#start-target')).to_have_value('4')
    expect(page.locator('#start-turn')).to_have_attribute('aria-pressed','false')
    recorder.get_by_role('button',name='Rename',exact=True).click()
    recorder.get_by_label('New workflow name').fill('Renamed QA')
    recorder.get_by_role('button',name='Save name',exact=True).click()
    expect(recorder.locator('#rec-list')).to_contain_text('Renamed QA')
    recorder.get_by_role('button',name='Delete',exact=True).click()
    recorder.get_by_role('button',name='Cancel',exact=True).click()
    expect(recorder.locator('#rec-list')).to_contain_text('Renamed QA')
    recorder.get_by_role('button',name='Delete',exact=True).click()
    recorder.get_by_role('button',name='Confirm delete',exact=True).click()
    expect(recorder.locator('#rec-list')).to_contain_text('No saved workflows')
    layout(page)
    print('PASS local preview recorder capture, pause, persisted list, reviewed one-pass playback, rename and delete')
    page.locator('#start-mask').click()
    expect(ip).to_have_text('Hidden')
    expect(page.locator('#start-copy')).to_be_disabled()
    with page.expect_response(base + '/api/connection') as result:
        page.locator('#start-refresh').click()
    assert result.value.ok
    expect(page.locator('#start-mask')).to_be_enabled()
    expect(ip).to_have_text('Hidden')
    page.locator('#start-mask').click()
    expect(ip).to_have_text(expected)
    layout(page)
    print('PASS interactive tour, installer selection, start page, IP refresh, visibility and device details')


def download_test(page):
    go(page, '/downloads')
    heading(page, 'Downloads & updates')
    panel = page.locator('#launcher')
    expect(panel).to_contain_text(re.compile(r'unsigned', re.I))
    records = {f['file']: f for f in manifest['files'] if f['file'].endswith(('.exe', '.apk'))}
    assert set(records) == {'Silent-MultiProfile-1.1.0.apk', 'Silent-MultiProfile-Setup-1.1.0.exe'}
    expect(panel.locator('a[download]')).to_have_count(2)
    expect(panel.locator('a[href$=".zip"]')).to_have_count(0)
    expect(panel).not_to_contain_text(re.compile(r'Portable ZIP|Download source|SHA-256', re.I))
    response = page.request.get(base + '/api/releases')
    assert response.ok
    catalogue = response.json()
    assert catalogue['version'] == manifest['version'] and len(catalogue['files']) == len(records)
    for meta in catalogue['files']:
        name = meta['file']
        expected = records.pop(name)
        assert all(meta[key] == expected[key] for key in ('bytes', 'sha256'))
        assert urlsplit(meta['url']).path == '/downloads/' + name
        link = panel.locator(f'a[href="{meta["url"]}"]')
        expect(link).to_be_visible()
        layout(page)
        with page.expect_download() as pending:
            link.click()
        download = pending.value
        assert download.suggested_filename == name and download.failure() is None, name
        data = download.path().read_bytes()
        assert len(data) == expected['bytes'] and hashlib.sha256(data).hexdigest() == expected['sha256'], name
        assert data.startswith(b'MZ' if name.endswith('.exe') else b'PK'), name
        download.delete()
    assert not records
    layout(page)
    page.locator('#system-filter').select_option('Windows')
    expect(page.locator('#vendor-grid')).to_contain_text('Microsoft Edge')
    page.locator('#system-filter').select_option('iOS')
    expect(page.locator('#vendor-grid')).to_contain_text('Apple Safari')
    layout(page)


def directory_test(page):
    system = page.locator('#system-filter')
    search = page.locator('#browser-search')
    cards = page.locator('.vendor[data-browser]')
    for platform, count in [('Windows', 6), ('MacOS', 6), ('Linux', 5),
                            ('Android', 6), ('iOS', 6), ('ChromeOS', 1), ('', 7)]:
        system.select_option(value=platform)
        expect(cards).to_have_count(count)
        expect(cards.locator('button.browser-get')).to_have_count(count)
        expect(cards.locator('button.browser-help')).to_have_count(count)
        expect(page.locator('#browser-count')).to_have_text(f'{count} browser' + ('s' if count != 1 else ''))
        for link in cards.locator('button.browser-get, button.browser-help').all():
            assert link.get_attribute('data-install-guide') and not link.get_attribute('href')
        if platform == 'Windows':
            expect(cards.locator('a.browser-launcher')).to_have_count(5)
        layout(page)
    for name in ('Chrome', 'Edge', 'Firefox', 'Brave', 'Opera', 'Samsung Internet', 'Safari'):
        search.fill(name.split()[0].lower())
        expect(cards).to_have_count(1)
        expect(cards).to_have_attribute('data-browser', name)
        expect(cards.locator('button.browser-get')).to_be_visible()
        cards.locator('.browser-update summary').click()
        expect(cards.locator('button.browser-help')).to_be_visible()
        layout(page)
    system.select_option(value='Windows')
    expect(cards).to_have_count(0)
    page.locator('#browser-clear').click()
    expect(search).to_have_value('')
    expect(system).to_have_value('')
    expect(cards).to_have_count(7)
    system.select_option(value='Windows')
    search.fill('firefox')
    guide_round_trip(page, cards.locator('a.browser-launcher'), 'Windows browser setup', nested_firefox=True)
    expect(system).to_have_value('Windows')
    expect(search).to_have_value('firefox')
    expect(cards).to_have_count(1)
    expect(cards).to_have_attribute('data-browser', 'Firefox')
    print('PASS single-window setup guide, nested publisher instructions and saved registration draft')


def exported_profiles(page):
    with page.expect_download() as pending:
        page.locator('#pt-export').click()
    download = pending.value
    try:
        assert download.suggested_filename.startswith('Silent-MultiProfile-profiles-')
        assert download.suggested_filename.endswith('.csv') and download.failure() is None
        with download.path().open('rb') as raw:
            assert raw.read(3) == b'\xef\xbb\xbf'
        with download.path().open(encoding='utf-8-sig', newline='') as stream:
            reader = csv.DictReader(stream, strict=True)
            assert reader.fieldnames == ['name', 'homepage', 'device_type', 'os', 'browser', 'notes']
            return list(reader)
    finally:
        download.delete()


def workspace_layout(page, *selectors):
    """Reuse each verified session at a second width without creating more accounts."""
    initial = page.viewport_size
    other = (820, 1024) if initial['width'] > 820 else (320, 640)
    try:
        for size in (initial, dict(width=other[0], height=other[1])):
            if size != initial:
                page.set_viewport_size(size)
            layout(page)
            for selector in selectors:
                item = page.locator(selector).first
                expect(item).to_be_visible()
                box = item.bounding_box()
                assert box and box['x'] >= -1 and box['x'] + box['width'] <= size['width'] + 1, (
                    urlsplit(page.url).path, selector, size, box)
    finally:
        page.set_viewport_size(initial)


def workspace_guide_test(page):
    guide = page.locator('.wb-path')
    expect(guide.locator('.wb-progress')).to_contain_text('0 of 4')
    expect(page.locator('.sidebar [data-nav="admin"]')).to_have_count(0)
    expect(page.locator('.sidebar [data-nav="overview"]')).to_have_attribute('aria-current', 'page')
    for section in ('devices', 'browsers', 'account'):
        action = guide.locator(f'[data-step="{section}"]')
        expect(action).to_be_visible()
        expect(action).to_have_attribute('href', '/dashboard/' + section)
    workspace_layout(page, '.wb-path [data-step="profiles"]', '.wb-path [data-step="account"]',
                     '.top [data-op="logout"]')
    guide.locator('[data-step="profiles"]').click()
    heading(page, 'Profile management')
    page.locator('.pt-new').click()
    editor = page.locator('#profile-form')
    expect(editor).to_be_visible()
    editor.locator('[name=name]').fill('Unsaved setup')
    page.locator('#wb-help').click()
    expect(page.locator('#smp-guide h1')).to_have_text('Workspace guide')
    expect(page.locator('.wb-manual [data-nav]')).to_have_count(0)
    page.locator('#smp-return').click()
    expect(editor.locator('[name=name]')).to_have_value('Unsaved setup')
    editor.locator('#cancel-modal').click()
    expect(editor).to_have_count(0)
    page.locator('.sidebar .brand').click()
    heading(page, 'Dashboard')
    expect(page).to_have_url(base + '/dashboard')
    expect(page.locator('#profile-table-panel')).to_have_count(0)
    expect(page.locator('#running-title')).to_be_visible()
    page.go_back()
    heading(page, 'Profile management')
    page.go_forward()
    heading(page, 'Dashboard')
    page.reload()
    heading(page, 'Dashboard')
    expect(page.locator('.public-site')).to_have_count(0)
    page.locator('.footer a[href="/downloads"]').click()
    heading(page, 'Downloads & updates')
    expect(page).to_have_url(base + '/dashboard')
    expect(page.locator('#workspace-downloads')).to_be_visible()
    page.locator('#smp-return').click()
    heading(page, 'Dashboard')
    expect(guide.locator('.wb-progress')).to_contain_text('0 of 4')
    guide.locator('[data-step="devices"]').click()
    heading(page, 'Devices')
    expect(page.locator('.sidebar [data-nav="devices"]')).to_have_attribute('aria-current', 'page')
    expect(page.locator('.device.selected-row')).to_have_count(1)
    workspace_layout(page, '.device.selected-row [data-op="logout"]', '#net-check')
    page.locator('.sidebar [data-nav="activity"]').click()
    heading(page, 'Activity')
    history = page.locator('#history-category')
    with page.expect_response(base + '/api/account/activity?category=security') as response:
        history.select_option(value='security')
    assert response.value.ok
    expect(history).to_be_focused()
    expect(page.locator('.history-events')).to_contain_text('Signed in')
    workspace_layout(page, '#history-category', '[data-history="refresh"]', '[data-history="export"]')
    print('PASS member workflow, cancel first draft, current device and filtered sign-in history')


def bulk_preview_test(page):
    import io
    import zipfile

    page.locator('#pt-import').click()
    panel = page.locator('.mp-import-panel')
    create = panel.locator('button[type=submit]')
    expect(create).to_be_disabled()
    file_input = panel.locator('[type=file]')
    errors = panel.locator('[role=alert]')
    invalid = b'name,notes\r\nBad,token=private-value\r\n,missing\r\n'
    file_input.set_input_files(dict(name='bad.csv', mimeType='text/csv', buffer=invalid))
    expect(errors).to_contain_text('CSV line 2')
    expect(errors).to_contain_text('CSV line 3')
    expect(errors).not_to_contain_text('private-value')
    expect(create).to_be_disabled()
    # Invalid quantities in the inactive pane must never block a valid file.
    panel.locator('[data-mode=manual]').click()
    panel.locator('[name=prefix]').fill('Draft')
    panel.locator('[name=quantity]').fill('0')
    expect(create).to_be_disabled()
    panel.locator('[data-mode=file]').click()
    data = b'name,device_type,os,browser\r\nWork,desktop,Windows,Edge\r\nTravel,phone,Android,Chrome\r\n'
    file_input.set_input_files(dict(name='profiles.csv', mimeType='text/csv', buffer=data))
    rows = panel.locator('.mp-import-preview li')
    expect(rows.locator('strong')).to_have_text(['Work', 'Travel'])
    expect(rows.last).to_contain_text('Android')
    expect(create).to_be_enabled()
    expect(errors).to_be_empty()
    assert panel.locator('form').evaluate('form => form.checkValidity()')
    select_all = panel.locator('#mp-import-all')
    expect(select_all).to_be_checked()
    rows.first.locator('[data-mp-row]').press('Space')
    expect(create).to_have_text('Create 1 profile')
    expect(panel.locator('[role=status]')).to_have_text('1 of 2 selected')
    assert select_all.evaluate('el => el.indeterminate')
    rows.last.locator('[data-mp-row]').press('Space')
    expect(create).to_be_disabled()
    expect(select_all).not_to_be_checked()
    select_all.press('Space')
    expect(create).to_have_text('Create 2 profiles')
    expect(create).to_be_enabled()
    workspace_layout(page, '.mp-import-browse', '.mp-import-panel button[type="submit"]')
    with page.expect_download() as pending:
        panel.locator('#mp-import-xlsx').click()
    download = pending.value
    try:
        assert download.suggested_filename == 'Silent-MultiProfile-sample.xlsx'
        template = download.path().read_bytes()
    finally:
        download.delete()

    def upload(data):
        file_input.set_input_files(dict(name='review.xlsx',
            mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer=data))

    def compressed(parts):
        result = io.BytesIO()
        with zipfile.ZipFile(result, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
            for path, body in parts.items():
                archive.writestr(path, body)
        return result.getvalue()

    upload(template)
    expect(rows.locator('strong')).to_have_text(['Project Alpha', 'Project Beta'])
    expect(create).to_be_enabled()
    with zipfile.ZipFile(io.BytesIO(template)) as archive:
        assert archive.testzip() is None
        parts = {path: archive.read(path) for path in archive.namelist()}
    sheet = 'xl/worksheets/sheet1.xml'
    shared = 'xl/sharedStrings.xml'
    rels = 'xl/_rels/workbook.xml.rels'
    content = '[Content_Types].xml'
    # Recompress independently and exercise the shared-string form used by Excel.
    parts[shared] = (b'<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
                     b'count="1" uniqueCount="1"><si><t>Ready &amp; reviewed</t></si></sst>')
    parts[content] = parts[content].replace(b'</Types>', b'<Override PartName="/xl/sharedStrings.xml" '
        b'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>')
    parts[rels] = parts[rels].replace(b'</Relationships>', b'<Relationship Id="rId2" '
        b'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" '
        b'Target="sharedStrings.xml"/></Relationships>')
    parts[sheet] = parts[sheet].replace(b't="inlineStr"><is><t>Project Alpha</t></is>', b't="s"><v>0</v>')
    upload(compressed(parts))
    expect(rows.locator('strong')).to_have_text(['Ready & reviewed', 'Project Beta'])
    expect(create).to_be_enabled()
    parts[sheet] = parts[sheet].replace(b't="s"><v>0</v>', b't="n"><f>1+1</f><v>2</v>')
    upload(compressed(parts))
    expect(errors).to_contain_text('Remove formulas')
    expect(create).to_be_disabled()
    expect(rows).to_have_count(0)
    print('PASS downloaded XLSX template, compressed shared strings and formula rejection')
    panel.locator('[data-mode=manual]').click()
    expect(create).to_be_disabled()
    panel.locator('[name=prefix]').fill('Draft')
    panel.locator('[name=quantity]').fill('2')
    expect(rows.locator('strong')).to_have_text(['Draft 01', 'Draft 02'])
    panel.locator('[name=quantity]').fill('200')
    expect(rows).to_have_count(200)
    expect(rows.last.locator('strong')).to_have_text('Draft 200')
    expect(create).to_have_text('Review 200 profiles')
    create.click()
    expect(panel.locator('#mp-import-question')).to_have_text('Create 200 new profiles?')
    expect(panel.locator('#mp-import-confirm')).to_be_enabled()
    expect(select_all).to_be_disabled()
    panel.locator('#mp-import-revise').click()
    expect(select_all).to_be_enabled()
    expect(panel.locator('#mp-import-confirm')).to_be_hidden()
    panel.locator('.mp-import-cancel').click()
    expect(panel).to_have_count(0)
    expect(page.locator('#pt-export-scope')).to_have_text('0 shown')
    print('PASS bulk CSV diagnostics, file validation, keyboard selection, generated names and cancellation')


def configuration_test(page, form):
    toggle = form.locator('#config-toggle')
    pool = form.locator('#config-pool')
    toggle.click()
    expect(toggle).to_have_attribute('aria-expanded', 'true')
    source = pool.locator('#config-source')
    vendor = pool.locator('#config-browser')
    source.select_option(value='Preset')
    vendor.select_option(value='Firefox')
    choices = pool.locator('.mp-config-row[data-config]')
    expect(choices.first).to_be_visible()
    filtered = choices.all_text_contents()
    assert all('Firefox' in text and 'Preset' in text for text in filtered)
    platform = pool.locator('#config-platform')
    platform.select_option(value='iOS')
    expect(choices).to_have_count(0)
    workspace_layout(page, '#config-source', '#config-browser', '#config-clear')
    pool.locator('#config-clear').click()
    expect(source).to_have_value('')
    expect(vendor).to_have_value('')
    expect(platform).to_have_value('')
    assert choices.count() > len(filtered)
    pool.locator('input[type=search]').fill('Linux desktop')
    choices.filter(has_text='Preset').click()
    expect(pool).to_be_hidden()
    expect(form.locator('[name=os]')).to_have_value('Linux')
    expect(form.locator('[name=browser]')).to_have_value('Firefox')
    expect(form.locator('[name=name]')).to_have_value('QA workspace')
    toggle.click()
    page.keyboard.press('Escape')
    expect(pool).to_be_hidden()
    expect(toggle).to_be_focused()
    workspace_layout(page, '#reset-profile', '#cancel-modal', '#save-open')
    print('PASS configuration source and browser filters, clear, apply, keep draft and Escape')


def profile_organization_test(page, notes):
    initial, label = 'QA Linux original', 'QA Linux Firefox'
    panel = page.locator('#preset-panel')
    picker = page.locator('#pt-preset')
    custom = picker.locator('option').filter(has_text=label)
    original = picker.locator('option').filter(has_text=initial)
    page.locator('#preset-manage').click()
    expect(panel).to_be_visible()
    panel.locator('#preset-name').fill(initial)
    panel.locator('#preset-device').select_option(value='desktop')
    panel.locator('#preset-os').select_option(value='Linux')
    panel.locator('#preset-browser').select_option(value='Firefox')
    layout(page)
    panel.locator('#preset-save').click()
    expect(original).to_have_count(1)
    page.reload()
    expect(original).to_have_count(1)
    page.locator('#preset-manage').click()
    panel.locator('[data-preset-edit]').click()
    expect(panel.locator('#preset-name')).to_have_value(initial)
    panel.locator('#preset-name').fill(label)
    panel.locator('#preset-save').click()
    expect(custom).to_have_count(1)
    expect(original).to_have_count(0)
    page.reload()
    expect(custom).to_have_count(1)
    expect(original).to_have_count(0)
    picker.select_option(value=custom.get_attribute('value'))
    expect(page.locator('#pt-quick')).to_be_checked()
    page.locator('.pt-new').click()
    form = page.locator('#profile-form')
    expect(form.locator('[name=os]')).to_have_value('Linux')
    expect(form.locator('[name=device_type]')).to_have_value('desktop')
    expect(form.locator('[name=browser]')).to_have_value('Firefox')
    form.locator('[name=name]').fill('Second workspace')
    form.locator('[name=notes]').fill('Second')
    form.locator('#new-tag').fill('temporary')
    form.locator('#add-tag').click()
    form.locator('[data-note-tag=temporary]').click()
    expect(form.locator('[name=notes]')).to_have_value('Second')
    form.locator('#new-tag').fill('qa2')
    form.locator('#new-tag').press('Enter')
    expect(form.locator('[name=notes]')).to_have_value('Second #qa2')
    form.get_by_role('button', name='Save profile', exact=True).click()
    picks = page.locator('[data-pt-pick]')
    scope = page.locator('#pt-export-scope')
    tags = page.locator('#pt-tag')
    clear = page.locator('[data-pt-bulk="reset"]')
    expect(picks).to_have_count(2)
    row = page.locator('.pt-table tbody tr').filter(has=page.get_by_text('Second workspace', exact=True))
    pin = row.locator('[data-pin-id]')
    only = page.locator('#only-pins')
    expect(row.locator('.pt-config strong')).to_have_text('Firefox')
    expect(pin).to_have_attribute('aria-pressed', 'false')
    pin.click()
    expect(pin).to_have_attribute('aria-pressed', 'true')
    only.check()
    expect(picks).to_have_count(1)
    expect(row).to_have_count(1)
    layout(page)
    page.reload()
    expect(custom).to_have_count(1)
    expect(pin).to_have_attribute('aria-pressed', 'true')
    only.check()
    expect(picks).to_have_count(1)
    expect(row).to_have_count(1)
    only.uncheck()
    expect(picks).to_have_count(2)
    pin.click()
    expect(pin).to_have_attribute('aria-pressed', 'false')
    picker.select_option(value='0')
    page.locator('#preset-manage').click()
    panel.locator('[data-preset-delete]').click()
    panel.locator('#preset-confirm-delete').click()
    expect(custom).to_have_count(0)
    page.reload()
    expect(picks).to_have_count(2)
    expect(pin).to_have_attribute('aria-pressed', 'false')
    expect(custom).to_have_count(0)
    expect(row.locator('.pt-config strong')).to_have_text('Firefox')
    expect(scope).to_have_text('2 shown')
    print('PASS custom preset create, edit, quick creation, pin filtering, reload and removal')
    vendor = page.locator('#pt-browser')
    vendor.select_option(value='Firefox')
    expect(scope).to_have_text('1 shown')
    expect(row).to_have_count(1)
    workspace_layout(page, '#pt-browser', '.pt-table [data-op="edit"]', '.pt-table [data-op="archive"]')
    page.locator('#pt-system').select_option(value='Windows')
    expect(scope).to_have_text('0 shown')
    expect(page.locator('#pt-export')).to_be_disabled()
    clear.click()
    expect(vendor).to_have_value('')
    expect(scope).to_have_text('2 shown')
    print('PASS combined browser and platform filtering, empty results and reset')
    page.locator('.pt-tag-chip[data-pt-tag="qa"]').click()
    expect(tags).to_have_value('qa')
    expect(scope).to_have_text('1 shown')
    filtered = exported_profiles(page)
    assert len(filtered) == 1 and filtered[0]['name'] == 'QA workspace'
    assert filtered[0]['notes'] == notes and filtered[0]['browser'] == 'Edge'
    tags.select_option(value='বাংলা')
    expect(picks).to_have_count(1)
    page.locator('#pt-system').select_option(value='Linux')
    expect(page.locator('#pt-export')).to_be_disabled()
    expect(scope).to_have_text('0 shown')
    clear.click()
    expect(tags).to_have_value('')
    expect(picks).to_have_count(2)
    page.locator('[data-pt-pick][aria-label="Include Second workspace in bulk actions"]').click()
    expect(scope).to_have_text('1 selected')
    selected = exported_profiles(page)
    assert len(selected) == 1 and selected[0]['name'] == 'Second workspace'
    assert selected[0]['notes'] == 'Second #qa2' and selected[0]['browser'] == 'Firefox'
    clear.click()
    expect(scope).to_have_text('2 shown')
    layout(page)

    for action, count in [('add', 2), ('remove', 0)]:
        page.locator('[data-pt-all]').click()
        expect(scope).to_have_text('2 selected')
        tag_input = page.locator('#pt-bulk-tag')
        tag_input.fill('#review')
        layout(page)
        with page.expect_response(lambda r: r.request.method == 'POST' and
                                  r.url == base + '/api/profiles/tags') as pending:
            page.locator(f'[data-pt-tag-action="{action}"]').click()
            page.locator('#pt-tag-apply').click()
        assert pending.value.ok, (action, pending.value.status)
        expect(page.locator('#status')).to_contain_text('Tag #review')
        expect(tag_input).to_have_count(0)
        expect(scope).to_have_text('2 shown')
        expect(page.locator('[data-pt-pick]:checked')).to_have_count(0)
        page.reload()
        expect(picks).to_have_count(2)
        expect(page.locator('.pt-tag-chip[data-pt-tag="review"]')).to_have_count(count)
    page.locator('#pt-sort').select_option(value='name:up')
    assert exported_profiles(page) == filtered + selected
    print('PASS exact and Unicode tag filters, bulk tag persistence, selected and filtered CSV exports')


def workspace_settings_test(page, login):
    form = page.locator('#workspace-preferences')
    settings_link = page.locator('.sidebar [data-nav="settings"]')
    defaults = dict(start='overview', preset='0', order='updated_at:down',
                    density='comfortable', motion='system')
    choices = dict(start='profiles', preset='4', order='name:up',
                   density='compact', motion='reduced')

    def check_values(values, *, tools, protect):
        expect(form).to_be_visible()
        for key, value in values.items():
            expect(form.locator(f'select[name="{key}"]')).to_have_value(value)
        expect(form.locator('[name="quick"]')).to_be_checked()
        expect(form.locator('[name="showTools"]')).to_be_checked(checked=tools)
        expect(form.locator('[name="protectExports"]')).to_be_checked(checked=protect)
        layout(page)

    def save():
        with page.expect_response(lambda r: r.request.method == 'PUT' and
                                  r.url == base + '/api/account/preferences') as saved:
            page.locator('#prefs-save').click()
        assert saved.value.ok, saved.value.status
        expect(page.locator('#prefs-feedback')).to_have_text(re.compile(r'^Settings saved\.'))

    settings_link.click()
    expect(page).to_have_url(base + '/dashboard/settings')
    check_values(defaults, tools=True, protect=False)
    for target in ('ws-start', 'ws-display', 'ws-addons', 'tool-catalog', 'ws-verify', 'ws-guide'):
        jump = page.locator(f'.ws-jump a[href="#{target}"]')
        jump.click()
        expect(page).to_have_url(base + '/dashboard/settings#' + target)
        expect(page.locator('#' + target)).to_be_visible()
    workspace_layout(page, '.ws-jump a[href="#ws-guide"]', '#prefs-save', '#prefs-defaults')
    print('PASS settings section shortcuts and responsive preference controls')
    source = Path(__file__).resolve().parents[1] / 'downloads/Silent-MultiProfile-Setup-1.1.0.exe'
    page.locator('#ws-input').set_input_files(source)
    expect(page.locator('#ws-digest')).to_contain_text('Match confirmed')
    wrong = bytearray(source.read_bytes())
    wrong[-1] ^= 1
    page.locator('#ws-input').set_input_files(dict(name=source.name, mimeType='application/octet-stream', buffer=bytes(wrong)))
    expect(page.locator('#ws-digest')).to_contain_text('No match')
    form.locator('[name=fileCheck]').uncheck()
    page.locator('#prefs-revert').click()
    expect(form.locator('[name=fileCheck]')).to_be_checked()
    print('PASS Windows EXE checksum, same-size mismatch and settings revert')
    for key, value in choices.items():
        form.locator(f'select[name="{key}"]').select_option(value=value)
    form.locator('[name="showTools"]').uncheck()
    form.locator('[name="protectExports"]').check()
    save()
    page.reload()
    check_values(choices, tools=False, protect=True)
    expect(page.locator('.shell[data-density="compact"][data-motion="reduced"]')).to_be_visible()

    # Use a new session to check that the account owns the saved startup choice.
    page.locator('header [data-op="logout"]').click()
    heading(page, 'Welcome back')
    login()
    expect(page).to_have_url(base + '/dashboard/profiles')
    heading(page, 'Profile management')
    expect(page.locator('#pt-sort')).to_have_value('name:up')
    expect(page.locator('#pt-preset')).to_have_value('4')
    expect(page.locator('#pt-quick')).to_be_checked()
    page.locator('.pt-new').click()
    editor = page.locator('#profile-form')
    for key, value in [('device_type', 'phone'), ('os', 'Android'), ('browser', 'Chrome')]:
        expect(editor.locator(f'[name="{key}"]')).to_have_value(value)
    page.locator('#close-profile').click()
    expect(editor).to_have_count(0)
    settings_link.click()
    check_values(choices, tools=False, protect=True)
    page.locator('#prefs-defaults').click()
    check_values(defaults, tools=True, protect=False)
    save()
    page.reload()
    check_values(defaults, tools=True, protect=False)
    print('PASS settings save, reload, fresh sign-in, Android profile defaults and reset')


def profile_test(page):
    go(page, '/dashboard/profiles')
    heading(page, 'Profile management')
    expect(page.get_by_role('heading', name='Choose your browser workspace')).to_be_visible()
    expect(page.locator('.pt-launch-links a[href="/downloads"]')).to_be_visible()
    workspace_layout(page, '.pt-new', '#pt-import', '#pt-preset', '#pt-browser', '.pt-launch-links a[href="/dashboard/browsers"]', '.pt-launch-links a[href="/downloads"]')
    bulk_preview_test(page)
    page.locator('.pt-new').click()
    form = page.locator('#profile-form')
    form.locator('[name=name]').fill('QA workspace')
    workspace_layout(page, '#create-ip', '#create-check')
    with page.expect_response(base + '/api/connection') as check:
        form.locator('#create-check').click()
    assert check.value.ok
    expect(form.locator('#create-ip')).to_have_value('')
    form.locator('#create-ip').fill('2001:db8:0::b')
    configuration_test(page, form)
    notes = 'Review, "team" #QA #বাংলা'
    form.locator('[name=notes]').fill(notes)
    system = form.locator('[name=os]')
    browser = form.locator('[name=browser]')
    for platform, name in [('MacOS', 'Safari'), ('Android', 'Samsung Internet'), ('Linux', 'Firefox'),
                           ('Android', 'Opera'), ('Windows', 'Brave'), ('Windows', 'Edge'), ('ChromeOS', 'Chrome')]:
        system.select_option(value=platform)
        browser.select_option(value=name)
        expect(browser).to_have_value(name)
    expect(browser.locator('option')).to_have_count(1)
    expect(form.locator('#create-ip')).to_have_value('2001:db8:0::b')
    layout(page)
    save = form.get_by_role('button', name='Save profile', exact=True)
    form.locator('#save-open').click()
    heading(page,'Open this profile in the installed app')
    expect(page).to_have_url(base + '/dashboard/profiles')
    page.locator('#smp-return').click()
    heading(page,'Profile management')
    launch = page.locator('.pt-play[data-profile-web]')
    expect(launch).to_be_visible()
    expect(page.locator('.pt-launch-target')).to_have_text('Play: Installed app required')
    layout(page)
    page.locator('.pt-check-link').click()
    expect(page.locator('#net-expected')).to_have_value('2001:db8::b')
    expect(page.locator('#net-count')).to_contain_text('1 / 200')
    go(page, '/dashboard/profiles')
    launch.click()
    heading(page,'Open this profile in the installed app')
    expect(page).to_have_url(base + '/dashboard/profiles')
    page.locator('#smp-return').click()
    heading(page,'Profile management')
    page.locator('.ws-review summary').click()
    expect(page.locator('.ws-review')).to_contain_text('Uses default start page')
    page.locator('.ws-review [data-op="edit"]').first.click()
    expect(system).to_have_value('ChromeOS')
    expect(browser.locator('option')).to_have_count(1)
    system.select_option(value='Windows')
    browser.select_option(value='Firefox')
    guide_round_trip(page, form.locator('#recommend [data-install-guide="Firefox"]'),
                     'Mozilla Firefox for Windows')
    expect(form.locator('[name=name]')).to_have_value('QA workspace')
    expect(form.locator('[name=notes]')).to_have_value(notes)
    expect(system).to_have_value('Windows')
    expect(browser).to_have_value('Firefox')
    form.locator('#reset-profile').click()
    expect(system).to_have_value('ChromeOS')
    expect(browser).to_have_value('Chrome')
    system.select_option(value='Windows')
    browser.select_option(value='Edge')
    save.click()
    expect(form).to_have_count(0)
    expect(page.locator('.pt-config strong')).to_have_text('Edge')
    profile_organization_test(page, notes)
    page.get_by_role('link', name='Browser setup for QA workspace').click()
    heading(page, 'Browser setup')
    expect(page.locator('#launch-plan')).to_contain_text('QA workspace')
    page.locator('form[data-form="assign"] button[type="submit"]').click()
    expect(page.locator('#status')).to_contain_text('assigned to')
    page.reload()
    expect(page.locator('#launch-plan')).to_contain_text('Edge')
    workspace_layout(page, '#profile-pick', '#session-pick', 'form[data-form="assign"] button[type="submit"]')
    page.locator('.sidebar [data-nav="overview"]').click()
    heading(page, 'Dashboard')
    expect(page.locator('.wb-path .wb-progress')).to_contain_text('3 of 4')
    expect(page.locator('.wb-path [data-step="profiles"]')).to_have_attribute('href', '/dashboard/profiles')
    expect(page.locator('.hero h2')).to_have_text('QA workspace')
    page.locator('.hero [data-op="edit"]').click()
    expect(page.locator('#editor #profile-form')).to_be_visible()
    expect(page.locator('#profile-form [name=name]')).to_have_value('QA workspace')
    page.locator('#cancel-modal').click()
    expect(page.locator('#profile-table-panel')).to_have_count(0)
    print('PASS profile create, edit, reset, device assignment, saved browser and setup progress')
    go(page, '/dashboard/settings')
    for addon in ('layout', 'tags'):
        control = page.locator('[data-addon=' + addon + ']')
        expect(control).to_have_text('Install')
        control.click()
        expect(control).to_have_text('Remove')
    page.reload()
    expect(page.locator('#tool-catalog [data-addon=tags]')).to_have_text('Remove')
    page.locator('#tool-catalog a[href*="devices"]').click()
    expect(page.locator('.layout-readout strong')).to_have_text(re.compile(r'^[0-9]+ × [0-9]+ px$'))
    layout(page)
    go(page, '/dashboard/profiles')
    page.locator('.pt-shelf [data-pt-tag=qa2]').click()
    expect(page.locator('[data-pt-pick]')).to_have_count(1)
    expect(page.locator('.pt-table .pt-name')).to_contain_text('Second workspace')
    go(page, '/dashboard/settings')
    for addon in ('layout', 'tags'):
        control = page.locator('[data-addon=' + addon + ']')
        control.click()
        expect(control).to_have_text('Install')
    print('PASS installing, using and removing both optional tools')
    for key in ('profileReview', 'fileCheck'):
        page.locator('#workspace-preferences [name=' + key + ']').uncheck()
    page.locator('#workspace-preferences [name=protectExports]').check()
    page.locator('#prefs-save').click()
    expect(page.locator('#prefs-feedback')).to_contain_text('Settings saved.')
    expect(page.locator('#ws-verify')).to_be_hidden()
    go(page, '/dashboard/profiles')
    expect(page.locator('#pt-export-hint')).to_contain_text('will be blank')
    expect(page.locator('.ws-review')).to_have_count(0)
    redacted = exported_profiles(page)
    assert len(redacted) == 2 and all(not row['notes'] and not row['homepage'] for row in redacted)
    go(page, '/dashboard/settings')
    page.locator('#prefs-defaults').click()
    page.locator('#prefs-save').click()
    expect(page.locator('#prefs-feedback')).to_contain_text('Settings saved.')
    go(page, '/dashboard/profiles')
    expect(page.locator('.ws-review')).to_have_count(1)
    assert any(row['notes'] == notes for row in exported_profiles(page))
    print('PASS switching both add-ons, private export and unchanged stored notes')
    page.locator('[data-pt-all]').click()
    page.locator('.pt-network').click()
    expect(page.locator('#net-count')).to_contain_text('2 / 200')
    page.locator('#net-find').fill('Second workspace')
    expect(page.locator('.net-item:visible')).to_have_count(1)
    expect(page.locator('#net-visible')).to_contain_text('1 selected outside')
    page.locator('#net-reset').click()
    expect(page.locator('.net-item:visible')).to_have_count(2)
    with page.expect_response(lambda r: r.url == base + '/api/connection') as check:
        page.locator('#net-check').click()
    assert check.value.ok and 'no-store' in check.value.headers['cache-control']
    expect(page.locator('#net-detail')).to_contain_text('Checked at')
    ids = page.locator('#net-ids').input_value().split(', ')
    assert len(ids) == 2
    page.locator('#net-expected').fill('192.0.2.11')
    page.locator('#net-save').click()
    page.locator('#net-cancel').click()
    expect(page.locator('#net-status')).to_contain_text('No changes made')
    page.locator('#net-save').click()
    page.locator('#net-apply').click()
    expect(page.locator('#net-status')).to_have_text('Saved for 2 profiles.')
    page.reload()
    expect(page.locator('[data-ip]')).to_have_text(['192.0.2.11','192.0.2.11'])
    page.locator('#net-ids').fill(ids[0])
    page.locator('#net-select').click()
    expect(page.locator('#net-count')).to_contain_text('1 / 200')
    page.locator('#net-expected').fill('2001:db8:0::1')
    page.locator('#net-save').click()
    page.locator('#net-apply').click()
    expect(page.locator('#net-status')).to_have_text('Saved for 1 profile.')
    assert sorted(page.locator('[data-ip]').all_inner_texts()) == ['192.0.2.11','2001:db8::1']
    page.locator('#net-ids').fill(','.join(ids))
    page.locator('#net-select').click()
    page.locator('#net-clear').click()
    page.locator('#net-apply').click()
    expect(page.locator('#net-status')).to_have_text('Cleared for 2 profiles.')
    expect(page.locator('[data-ip]')).to_have_text(['Not set','Not set'])
    layout(page)
    print('PASS device connection request, profile ID selection, bulk save, IPv6 edit, cancellation and clear')
    go(page, '/dashboard/profiles')
    target = page.locator('.pt-table tbody tr').filter(has_text='Second workspace')
    label = target.locator('.pt-meta span').first.inner_text()
    expect(target.locator('[data-op=delete]')).to_have_count(0)
    target.locator('[data-op=archive]').click()
    target.locator('[data-op=yes-archive]').click()
    expect(page.locator('#status')).to_contain_text('Profile archived')
    page.locator('.pt-toggle-archive').click()
    target.locator('[data-op=delete]').click()
    field = page.locator('#delete-id')
    submit = page.locator('.pt-delete-form [type=submit]')
    expect(field).to_be_focused()
    field.fill('P-0000')
    expect(submit).to_be_disabled()
    field.press('Escape')
    expect(field).to_have_count(0)
    expect(target.locator('[data-op=delete]')).to_be_focused()
    target.locator('[data-op=restore]').click()
    expect(page.locator('#status')).to_contain_text('Profile restored')
    target.locator('[data-op=archive]').click()
    target.locator('[data-op=yes-archive]').click()
    expect(page.locator('#status')).to_contain_text('Profile archived')
    page.locator('.pt-toggle-archive').click()
    target.locator('[data-op=delete]').click()
    field.fill(label)
    expect(submit).to_be_enabled()
    workspace_layout(page, '#delete-id', '.pt-delete-form [type=submit]')
    with page.expect_response(lambda r: r.url.endswith('/delete') and r.request.method == 'POST') as removed:
        submit.click()
    assert removed.value.ok
    expect(page.locator('#status')).to_contain_text(label+' permanently deleted.')
    expect(page.locator('#profile-list')).to_contain_text('No archived profiles')
    page.reload()
    expect(page.locator('.pt-table tbody tr')).to_have_count(1)
    expect(page.locator('.pt-table')).to_contain_text('QA workspace')
    go(page, '/dashboard/activity')
    expect(page.locator('.history-events')).to_contain_text('Profile permanently deleted')
    print('PASS new expected IP, search and reset, delete cancellation, restoration, typed confirmation, persistence and audit')


def captured_code(kind):
    # Only available to the pipe created by the CI harness. No public test endpoint.
    print('READ_CAPTURE', flush=True)
    mail = message_from_bytes(base64.b64decode(sys.stdin.readline()), policy=policy.default)
    text = mail.get_body(preferencelist=('plain',)).get_content()
    match = re.search(re.escape(base) + r'/[\w-]+#' + kind + r'=([0-9a-f]{64})', text)
    if not match:
        raise RuntimeError('Expected a one-time link in the private TLS mail capture')
    return match.group(1)


def account_test(page):
    email = 'playwright-' + secrets.token_hex(5) + '@stage.invalid'
    password = secrets.token_hex(16)
    form = page.locator('#auth-form')

    def submit(**fields):
        for name, value in fields.items():
            form.locator(f'input[name="{name}"]').fill(value)
        form.locator('button[type="submit"]').click()

    go(page, '/register')
    form.locator('[name="agree"]').check()
    submit(name='Browser Test', email=email, password=password, confirmation=password)
    heading(page, 'Verify your email')
    submit(token=captured_code('verify'))
    heading(page, 'Welcome back')
    submit(email=email, password=password)
    heading(page, 'Dashboard')
    workspace_guide_test(page)
    workspace_settings_test(page, lambda: submit(email=email, password=password))
    profile_test(page)
    go(page, '/dashboard/account')
    heading(page, 'Account & security')
    workspace_layout(page, '#mfa-start', '[data-form="account"] button', '[data-form="password"] button')
    page.locator('#mfa-start').click()
    mfa = page.locator('#mfa-step form')
    mfa.locator('[name="password"]').fill(password)
    mfa.locator('[type="submit"]').click()
    codes = page.locator('.mfa-codes code')
    expect(codes).to_have_count(8)
    layout(page)
    backups = codes.all_inner_texts()
    assert len(set(backups)) == 8
    key = base64.b32decode(page.locator('.mfa-enrollment code').first.inner_text())
    mfa.locator('[name="password"]').fill(password)
    mfa.locator('[name="saved"]').check()
    # Verify the newly issued test key with a standard authenticator calculation.
    digest = hmac.digest(key, (int(time.time()) // 30).to_bytes(8, 'big'), 'sha1')
    offset = digest[-1] & 15
    number = int.from_bytes(digest[offset:offset + 4], 'big') & 0x7fffffff
    mfa.locator('[name="code"]').fill(f'{number % 1000000:06d}')
    mfa.locator('[type="submit"]').click()
    heading(page, 'Welcome back')
    submit(email=email, password=password)
    submit(code=backups[0])
    heading(page, 'Dashboard')
    page.locator('header [data-op="logout"]').click()
    heading(page, 'Welcome back')
    page.locator('.auth-links a[href="/forgot-password"]').click()
    submit(email=email)
    heading(page, 'Choose a new password')
    replacement = secrets.token_hex(16)
    submit(token=captured_code('reset'), password=replacement, confirmation=replacement)
    submit(code=backups[1])
    heading(page, 'Welcome back')
    submit(email=email, password=replacement)
    heading(page, 'Dashboard')
    page.locator('header [data-op="logout"]').click()
    heading(page, 'Welcome back')


def main():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv('CHROME_CHANNEL', 'chrome'), headless=True)
        print('Browser version', browser.version)
        try:
            for name, width, height in viewports:
                context = browser.new_context(viewport={'width': width, 'height': height},
                                              is_mobile=width <= 820, has_touch=width <= 820,
                                              accept_downloads=True)
                # Keep the fixture local, including when the HTML references hosted fonts.
                context.route('**/*', lambda route: route.continue_()
                              if route.request.url.startswith(base + '/') else route.abort())
                page = context.new_page()
                page.set_default_timeout(10000)
                errors = []
                page.on('pageerror', lambda error: errors.append(type(error).__name__))
                page.on('response', lambda r: errors.append((urlsplit(r.url).path, r.status))
                        if r.status >= 400 and r.url.startswith(base + '/') else None)
                try:
                    auth_test(page)
                    # Only the intentional signed-out settings visit may return 401.
                    assert errors == [('/api/me', 401)], errors
                    errors.clear()
                    start_and_showcase_test(page)
                    download_test(page)
                    directory_test(page)
                    print("PASS", name, "browser search, platform filters and update links")
                    if os.getenv('INBOX_TEST') == '1' and name in ('desktop', 'phone'):
                        account_test(page)
                        print('PASS', name, 'signup, mail verification, MFA, backup login, reset and sign-out')
                    assert not errors, errors
                    print('PASS', name, 'layout, navigation, registration agreement, legal links and downloads')
                finally:
                    context.close()
        finally:
            browser.close()


if __name__ == '__main__':
    main()
