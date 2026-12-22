-- audit, 22 dec 2026: the applicant's documents bucket takes files up to 10 MB, of the kinds the agents can read and the
-- ones our own code writes there. the page already said so; now storage does too. (undo: set both to null)
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array[
         'application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
         'text/plain', 'text/markdown',
         'application/json', 'text/html' -- written by the server: tailored CVs, and the page a form-filling run stopped on
       ]
 where id = 'documents';
