-- The picture chats show for a shared quote's link: a PNG drawn in the browser of whoever
-- shares it. `shows` is what the public page said when it was drawn (words, names, color,
-- date); once that changes the picture is out of date and isn't used, until the next share.
create table share_pictures (
  code text primary key references share_links (code) on delete cascade,
  png blob not null,
  shows text not null
);
