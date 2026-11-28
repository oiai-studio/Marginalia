"""Send one EPUB through authenticated Gmail SMTP. Credentials stay in env."""
import json
import os
from pathlib import Path
import re
import smtplib
import ssl
import sys
from email.message import EmailMessage
from email.utils import formatdate, make_msgid


def message(file, title, sender, recipient):
    if not re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+", sender):
        raise ValueError('Invalid sender address')
    if not re.fullmatch(r'[A-Za-z0-9._+-]+@(?:free\.)?kindle\.com', recipient, re.I):
        raise ValueError('Recipient must be a Send-to-Kindle address')
    book = Path(file)
    data = book.read_bytes()
    if book.suffix != '.epub' or not data or len(data) > 30_000_000:
        raise ValueError('EPUB must be non-empty and under 30 MB')
    mail = EmailMessage()
    mail['From'], mail['To'], mail['Subject'] = sender, recipient, title
    mail['Date'], mail['Message-ID'] = formatdate(localtime=False), make_msgid(domain='marginalia.local')
    mail.set_content('Your Marginalia research edition is attached.\n')
    mail.add_attachment(data, maintype='application', subtype='epub+zip', filename=book.name)
    return mail


def main():
    sender, recipient = os.environ['KINDLE_FROM'], os.environ['KINDLE_TO']
    password = ''.join(os.environ['KINDLE_SMTP_PASSWORD'].split())
    if not password:
        raise ValueError('Missing Gmail app password')
    verify = sys.argv[1] == '--verify'
    mail = None if verify else message(sys.argv[1], sys.argv[2], sender, recipient)
    with smtplib.SMTP_SSL('smtp.gmail.com', 465, context=ssl.create_default_context(), timeout=60) as smtp:
        smtp.login(sender, password)
        if verify:
            smtp.noop()
            print(json.dumps({'status': 'authenticated'}))
            return
        refused = smtp.send_message(mail)
        if refused:
            raise RuntimeError('SMTP refused recipient')
    print(json.dumps({'messageId': str(mail['Message-ID']), 'status': 'smtp-accepted'}))


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        # SMTP errors can echo addresses. Keep credentials/recipients out of logs.
        print('Kindle SMTP send failed: ' + type(error).__name__, file=sys.stderr)
        sys.exit(1)
