import tempfile
from pathlib import Path
import unittest
from smtp import message

class MailTests(unittest.TestCase):
    def test_epub_is_an_actual_attachment(self):
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / 'Marginalia.epub'
            file.write_bytes(b'EPUB fixture')
            mail = message(file, 'Marginalia test', 'sender@gmail.com', 'reader@kindle.com')
            attachments = list(mail.iter_attachments())
            self.assertEqual(len(attachments), 1)
            self.assertEqual(attachments[0].get_content_type(), 'application/epub+zip')
            self.assertEqual(attachments[0].get_payload(decode=True), b'EPUB fixture')
            self.assertEqual(attachments[0].get_filename(), 'Marginalia.epub')
            with self.assertRaises(ValueError):
                message(file, 'Test', 'sender@gmail.com', 'reader@example.com')
            with self.assertRaises(ValueError):
                message(file, 'Test', 'sender@gmail.com\nBcc: other@example.com', 'reader@kindle.com')
